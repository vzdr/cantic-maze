// Logins that the website never made.
//
// Many a website signs somebody in with a token that says in plain letters whose it is (a JSON Web Token). Behind that stands a signature, so that nobody can change a word of it. Whoever looks for a
// way in tries whether the website looks at the signature at all. They write somebody else's number into their own token and leave the rest, or have it say that it needs no signature, or that it is
// signed in another way. A website that looks says no. One that does not is open to everybody.
//
// A token is somebody's login, and whoever is taken here for one who makes them up is shut out. So only this counts, which no browser and no app does by itself:
//
//   - The signature of one of the website's own under other words. No two texts ever have the same one, so somebody changed them.
//   - From a program that a person runs by hand, and that had shown one of the website's own: another one of that kind, in the same place, that is not signed. Or the very words of that one, or
//     its key, with another way of signing.
//
// What looks a little like it:
//
//   - A website that puts the same signature under everything, because whoever wrote it made one up. Then it is none, and nothing counts that stands above it. Until several different ones were seen
//     it only counts of a program run by hand.
//   - One that hands out tokens that are not signed, to its guests say, or takes them. Then no such one is a sign there.
//   - Something in front of the website that looks at the signature, and passes the token on without it. Then no signed one is ever shown here.
//   - A token in the address: some ways of signing in elsewhere send one there that is not signed, on purpose. Those are not looked at.
//   - The same words written with other letters. What is compared is what they say.
//
// Nothing of a token is kept but what stands for it, and the names of the fields in it.

import { isDrawn, longMarkOf, type Thing, valuesShown } from "./logins.js";
import { remember } from "./small.js";

/** A token, as somebody shows it or the website hands it out. */
export interface Token {
    /** What stands for all of it, for what is signed of it, and for what it says of somebody. */
    mark: number;
    signed: number;
    says: number;
    /** What stands for its signature, and 0 where it has none, or none that was drawn. */
    signature: number;
    isSigned: boolean;
    /** The way in which it says that it is signed, and with which key. */
    way: string;
    key: string;
    /** What the fields are called in which it says something, and what stands for all that stays the same from one of somebody's to their next. */
    names: string[];
    whose: number;
    /** The name of the cookie that it stands in, and "" for one that stands in a header. */
    called: string;
}

export interface Tokens {
    /** Notes tokens that are the website's own: it handed them out (isHandedOut), or gave somebody for them what it gives no stranger. */
    makes(things: Thing[], isHandedOut: boolean): void;
    /**
     * The first one of those shown that nobody but its sender can have made. hand is the plugin's own name for a program that a person runs by hand, and "" for anybody else. loginOf gives what
     * the login is held by that is shown.
     */
    forgedIn(shown: () => Token[], hand: string, loginOf: () => number | undefined): Forged | undefined;
}

export interface Forged {
    /** What stands for it, and for the one that it was made of. */
    mark: number;
    own: number;
    /** What the login of that one is held by, where the same program had shown it. */
    login?: number;
    /** Whether that program had shown tokens of several people: it may be a server that asks for each of them, and only one of those did it. */
    isOneOfSeveral: boolean;
}

const LONGEST = 8000;
const MOST_MADE = 5000;
const MOST_HANDS = 500;
/** So many of the website's own are known of one program. */
const MOST_OF_ONE = 8;
const MOST_NAMES = 40;
/** With so many different signatures it is certain that the website draws another one each time. */
const DIFFERENT_ENOUGH = 3;
/** Whoever changes a token adds a word or two to what it says. */
const MOST_ADDED = 2;

/** What a token says anew each time, whosever it is: besides, any number that is a time. */
const EVERY_TIME = /^(?:iat|exp|nbf|jti|sid|ati|uti|rh|nonce|auth_time|at_hash|c_hash|session_state|session_id)$/i;
const isATime = (said: unknown): boolean => typeof said === "number" && said >= 1e9;

const THREE_PARTS = /^(e[yw][\w+/-]*)={0,2}\.([\w+/-]*)={0,2}\.([\w+/-]*)={0,2}$/;

/** What a part of a token says, letter by letter, and its fields. Null where it says nothing of the kind. */
function read(part: string): { text: string; fields: Record<string, unknown> } | null {
    try {
        const text = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
        const fields = JSON.parse(text) as unknown;
        return typeof fields === "object" && fields !== null && !Array.isArray(fields) ? { text, fields: fields as Record<string, unknown> } : null;
    } catch {
        return null;
    }
}

const word = (said: unknown): string => (typeof said === "string" || typeof said === "number" ? String(said).trim() : "");

/** A value as a token, or null where it is none. */
export function tokenOf(value: string, called: string): Token | null {
    const parts = value.length > LONGEST ? null : THREE_PARTS.exec(value);
    const [head, said] = parts === null ? [null, null] : [read(parts[1]), read(parts[2])];
    if (parts === null || head === null || said === null || !("alg" in head.fields || /^jwt$/i.test(word(head.fields.typ)))) {
        return null;
    }
    const way = word(head.fields.alg).toLowerCase();
    return {
        mark: longMarkOf(value),
        signed: longMarkOf(`${head.text}.${said.text}`),
        says: longMarkOf(said.text),
        signature: isDrawn(parts[3]) ? longMarkOf(parts[3]) : 0,
        isSigned: parts[3] !== "" && way !== "" && way !== "none",
        way,
        key: word(head.fields.kid),
        names: Object.keys(said.fields).slice(0, MOST_NAMES),
        whose: longMarkOf(JSON.stringify(Object.entries(said.fields).filter(([name, value]) => !EVERY_TIME.test(name) && !isATime(value)))),
        called,
    };
}

/** The tokens that a request shows, in its cookies and in the headers for that. */
export const tokensIn = (headers: Headers): Token[] => valuesShown(headers).flatMap(([value, called]) => tokenOf(value, called) ?? []);

/** Whether one says the same kind of things as another: a word or two may be new in it, and some may be missing. */
function isAlike(names: string[], known: string[]): boolean {
    const both = names.filter((name) => known.includes(name)).length;
    return both > 0 && 2 * both >= known.length && names.length - both <= MOST_ADDED;
}

/** Whether something is signed with the key of another one, or says the very same, and names another way of signing. A key for everybody to read is never taken for a secret by the website itself. */
const isSignedAnew = (token: Token, own: Token): boolean =>
    token.way !== own.way && (token.says === own.says || (token.key !== "" && token.key === own.key && token.way.startsWith("hs") && !own.way.startsWith("hs")));

export function createTokens(): Tokens {
    /** The website's own by their signatures: what is signed with each. isNone is whether it was found under other words as well, as no signature is. */
    const made = new Map<number, { mark: number; signed: number; isHandedOut: boolean; isNone: boolean }>();
    /** The signatures that it was seen to hand out, as many as it takes to know that each is another one. */
    const different = new Set<number>();
    let hasUnsigned = false;
    /** What each program run by hand showed that was the website's own, the latest first, and what that login is held by. */
    const shownBy = new Map<string, (Token & { login?: number })[]>();

    return {
        makes(things, isHandedOut) {
            for (const token of things.flatMap(({ text, called }) => tokenOf(text, called) ?? [])) {
                hasUnsigned ||= !token.isSigned;
                if (!token.isSigned || token.signature === 0) {
                    continue;
                }
                const { mark, signed, isHandedOut: wasHandedOut, isNone: wasNone } = made.get(token.signature) ?? { ...token, isHandedOut, isNone: false };
                const isNone = wasNone || signed !== token.signed;
                remember(made, token.signature, { mark, signed, isHandedOut: isHandedOut || wasHandedOut, isNone }, MOST_MADE);
                if (isNone) {
                    different.delete(token.signature);
                } else if (isHandedOut && different.size < DIFFERENT_ENOUGH) {
                    different.add(token.signature);
                }
            }
        },
        forgedIn(shown, hand, loginOf) {
            if (made.size === 0) {
                return undefined;
            }
            for (const token of shown()) {
                const [own, before] = [made.get(token.signature), hand === "" ? [] : (shownBy.get(hand) ?? [])];
                if (own?.signed === token.signed) {
                    if (hand !== "" && !before.some(({ mark, called }) => mark === token.mark && called === token.called)) {
                        remember(shownBy, hand, [{ ...token, login: loginOf() }, ...before].slice(0, MOST_OF_ONE), MOST_HANDS);
                    }
                    continue;
                }
                const isChanged = own !== undefined && !own.isNone && (hand !== "" || (own.isHandedOut && different.size >= DIFFERENT_ENOUGH));
                const from = before.find((one) => {
                    if (isChanged) {
                        return one.signature === token.signature;
                    }
                    return token.isSigned ? isSignedAnew(token, one) : !hasUnsigned && one.called === token.called && isAlike(token.names, one.names);
                });
                const itsOwn = from?.mark ?? (isChanged ? own.mark : undefined);
                if (itsOwn !== undefined) {
                    return { mark: token.mark, own: itsOwn, login: from?.login, isOneOfSeveral: new Set(before.map(({ whose }) => whose)).size > 1 };
                }
            }
            return undefined;
        },
    };
}
