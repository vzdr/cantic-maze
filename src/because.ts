// Why somebody was locked out, in words that whoever runs a website understands. The demo says them (demo.ts), and so does the log of a website where the plugin guards
// by itself, which has no private page to say them on (core.ts).

import type { Sign } from "./hunt.js";

/**
 * What a visitor did, for each thing the plugin goes by. It stands after "because it". PATH is what was asked for, and HERE what the website is called: "the shop" in
 * the demo, "your site" everywhere else.
 */
const BECAUSE: Record<Sign, string> = {
    bait: "asked for PATH. That is only there as bait: nobody who uses HERE asks for it",
    stolen: "used a key that it took from the made-up company",
    marked: "came back with the cookie it was given when it was caught",
    tripwire: "went to PATH, which you set as a trap",
    "called-out": "was called an attacker by your own code",
    traversal: "tried to climb out of the website's folder",
    injection: "sent a database command",
    script: "sent a script that is meant for somebody else's browser",
    template: "sent a formula to see if the server would run it",
    command: "sent a system command",
    "cloud-keys": "asked for the server's cloud keys",
    "header-split": "tried to slip in headers of its own",
    pollution: "tried to rewrite the server's own objects",
    exploit: "sent something that is known for breaking into other software",
    tool: "says itself that it is a program for breaking in",
    loot: "asked for people's details without signing in. HERE would have handed them out, and the plugin kept them back",
    harvest: "read one person's record after another",
    accounts: "tried to reach one person's things with another person's login",
    forged: "showed a login that it had made up or changed",
    walked: "kept asking for addresses that don't exist",
    refused: "kept asking for what it is refused",
    rejected: "kept sending what HERE rejects",
    "sign-in": "tried one wrong password after another",
    "many-names": "tried a wrong password for one name after another. If those were your own people, the first right password lets all of them back in",
    census: "went through the records one after another",
    disguise: "claimed to come from inside HERE's own network",
    mask: "pretended to be one of HERE's own pages",
    verb: "used a kind of request that no browser uses",
    "bare-admin": "asked for an admin address without signing in",
    probe: "kept sending things that only test for holes",
};

/** The end of the sentence "It is locked out, because it ...". */
export const because = (sign: Sign | undefined, path: string, here: string): string =>
    (sign !== undefined && BECAUSE[sign] ? BECAUSE[sign] : "did what only an attacker does")
        .replace(/HERE/g, () => here)
        .replace(/(\. )([a-z])/g, (_, end: string, letter: string) => end + letter.toUpperCase())
        .replace("PATH", () => path);
