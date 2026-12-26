// How a website says that a password was wrong.
//
// An API says it with a number. Most websites do not: they show the page again that it was typed on, or send whoever typed it back there, and an older API says it in the text of an answer
// that is fine otherwise. Taken by the number alone one wrong password after the other looks like as many visits. So where somebody typed a password at an address
// that has to do with signing in, this file reads what came back. Where that is not certain it counts as right: a wrong one that is missed costs a guess, and a right one
// that is taken for wrong could cost a front end that signs in a whole company.

import { isSignIn } from "./hunt.js";
import { isPage } from "./leaks.js";

const A_PASSWORD = /\btype\s{0,5}=\s{0,5}["']?password\b/gi;
/** So many places are looked at in a page, and so far back for the field that it stands in. */
const MOST_PLACES = 200;
const LONGEST_FIELD = 2000;

/** Whether a page has a field in it where somebody types a password. */
function asksForAPassword(page: string): boolean {
    let places = 0;
    for (const { index } of page.matchAll(A_PASSWORD)) {
        const before = page.slice(Math.max(0, index - LONGEST_FIELD), index);
        const opens = before.lastIndexOf("<");
        if (opens >= 0 && /^<input\s/i.test(before.slice(opens, opens + 7)) && !before.includes(">", opens)) {
            return true;
        }
        if (++places >= MOST_PLACES) {
            break;
        }
    }
    return false;
}

/** What follows a word for signing in where the password was right: "/login/success", and "/login/2fa" where something more is asked for. */
const WAS_RIGHT = /[/?&=_-](?:success\w*|succeeded|completed?|done|ok|welcome|callback|continue|logged_?in|2fa|mfa|otp|totp|sms|codes?|two[-_]?factor|second|step|verify|verification|challenge|confirm|device|passkey|webauthn)\b/i;

/** And what follows it where it was wrong, whatever else does. */
const WAS_WRONG = /[/?&=_-](?:errors?|err|fail\w*|invalid|wrong|denied|bad|incorrect)\b/i;

/** Whether an answer sends its visitor back to where they signed in. */
export function leadsBack(pathname: string, to: string): boolean {
    const [, host, there = ""] = /^((?:https?:)?\/\/[^/?#]*)?([^?#]*)/i.exec(to) ?? [];
    const plain = (address: string) => address.replace(/\/$/, "");
    // Rails has the form for "/session" at "/session/new".
    const isSame = there === "" ? host === undefined && to !== "" : [plain(pathname), `${plain(pathname)}/new`].includes(plain(there)) || plain(pathname).endsWith(`/${plain(there)}`);
    const said = to.slice(host?.length ?? 0);
    return (isSame || isSignIn(there)) && (WAS_WRONG.test(said) || !WAS_RIGHT.test(said));
}

const NO = /^(?:error|errors|err|fail|failed|failure|invalid|denied|unauthori[sz]ed|forbidden|wrong|ko|nok|no|false|0|-1)$/i;
/** By which names an API says whether something worked, and by which that something did not. */
const WORKED = ["success", "ok", "status", "result", "valid", "authenticated", "loggedin", "isauthenticated", "issuccess"];
const DID_NOT = ["error", "errors", "err", "errormessage", "errorcode"];
/** What it says where it asks for something more, once the password was right, and what where that was wrong. */
const ASKS_FOR_MORE = /2fa|mfa|otp|twofactor|twostep|secondfactor|multifactor|onetime|authenticator/;
const IS_WRONG = /invalid|wrong|incorrect|fail|expired|denied|mismatch/;

const inOne = (said: string): string => said.slice(0, 200).replace(/[-_ ]/g, "").toLowerCase();
const isSomething = (value: unknown): boolean => value !== null && value !== false && value !== 0 && value !== "";

/** Whether data says that something did not work: {"success":false}, {"status":"error"}, {"error":"Wrong password"}, and an address with an error in it to go on to. */
function saysNo(text: string): boolean {
    let said: unknown;
    try {
        said = JSON.parse(text);
    } catch {
        return false;
    }
    if (said === false) {
        return true;
    }
    if (typeof said !== "object" || said === null || Array.isArray(said)) {
        return false;
    }
    const words = Object.values(said).filter((value) => typeof value === "string").map(inOne);
    const asksForMore = words.some((word) => ASKS_FOR_MORE.test(word)) || Object.entries(said).some(([name, value]) => isSomething(value) && ASKS_FOR_MORE.test(inOne(name)));
    if (asksForMore && !words.some((word) => IS_WRONG.test(word))) {
        return false;
    }
    return Object.entries(said).some(([name, value]) => {
        const called = inOne(name);
        if (WORKED.includes(called)) {
            return value === false || value === 0 || (typeof value === "string" && NO.test(value.trim()));
        }
        if (DID_NOT.includes(called)) {
            return isSomething(value) && !(typeof value === "object" && Object.keys(value as object).length === 0);
        }
        return called === "url" && typeof value === "string" && /[?&]error=/i.test(value);
    });
}

/** Whether what a sign-in was answered with, which is fine by its number, says that it was wrong. */
export const saysItWasWrong = (type: string, text: string): boolean => (isPage(type) ? asksForAPassword(text) : saysNo(text));
