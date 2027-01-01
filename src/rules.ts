// The rules the plugin goes by, and how newer ones may take their place.
//
// What tells a hunt from a visit changes faster than anybody updates a package. So the rules are
// not code but one file (rules.json), and a newer one can come with the maze service's list. That
// is worth something only if nobody can use it against a website. Therefore:
//
//   - A file is taken only with a signature made with a key that is not on any server. Somebody
//     who took over the maze service could hand out no rules of their own.
//   - A file can say what looks like a hunt, and nothing else. It cannot make the plugin send
//     anything more, name a visitor, or run anything.
//   - Before it is used it is tried out: every pattern has to be quick, whatever it is given, and
//     none may see a hunt in what ordinary visitors do. If one does, the whole file is left alone.
//   - How much is enough to hold somebody can be changed by half at most, up or down.
//   - Whatever goes wrong, the rules from before go on.

import { BUILT_IN } from "./built-in.js";

/** How many of each count as a hunt (weigh.ts says of what). */
export interface Enough {
    missing: number;
    missingPages: number;
    refusedBare: number;
    refused: number;
    rejected: number;
    signIns: number;
    records: number;
    together: number;
    timesServed: number;
}

/** What is said of people, in data: how it is called, and what it looks like. */
type Detail = [called: string, looksLike: string];

/** The same as it is looked for in data, and how the name alone looks: where nothing is called like that nothing has to be looked for. */
export interface InData extends RegExp {
    called: RegExp;
}

/** The lists that say what is looked at of what was sent. */
/** follows is what may stand behind a word for shops at the end of an address, at a name under which something says where it is, and person one that only a person has. */
type Whose = "follows" | "at" | "person";
type SentList = "narrow" | "places" | "searches" | "texts" | "programs" | "pages" | "words" | "inNarrow" | "inPlaces" | "inSearches" | "inTexts" | "inOthers" | "inForms" | "inToolsOthers";

/** The rules as they are written. */
interface Written {
    about?: string;
    /** Which rules these are, and when they were made: later ones have a higher number. */
    number: number;
    made?: string;
    /** For the maze service: it hands these to every website within the hour. Somebody uses the hole they close already, or the rules before them hurt the wrong people. */
    urgent?: boolean;
    signs: {
        inText: [string, string][];
        /** The same, from somebody who is not signed in: whoever is may name a file of a machine that is theirs, or a program on it. */
        inBare?: [string, string][];
        climbInPath: string;
        climbInQuery: string;
        lineInPath: string;
        exploit: string;
        pollution: string;
        loneQuote: string;
        /**
         * What says too little to be a trick: a word, a number, a date, a mail address. Nearly everything that is ever sent is
         * one, and is not looked at any further. Newer rules that look for a plain word have to make this smaller.
         */
        plain?: string;
        staffOnly: string;
        tools: string;
        itself: string;
        freeText: string[];
        usualMethods: string[];
        methodHeaders: string[];
        addressHeaders: string[];
        claims: string[];
        odd: string[];
    };
    /**
     * Holes that everybody knows of, each with what a request has to say to go through it: all that is named here has to
     * be there. It is how a website is kept from a new one before anybody has mended it. The name is for whoever reads this.
     */
    known?: { hole: string; method?: string; address?: string; header?: string; says?: string; sent?: string }[];
    /**
     * What is looked at of what was sent (sent.ts): of which kinds, and in which fields. narrow names the fields that
     * nobody writes a sentence in, places those that hold an address or a file's name, searches those that say what is looked for,
     * texts those that people write in as they like, programs those of them where some write in a language that machines read, pages others where somebody may put a piece of a page, and secret what is never looked at. signIn is what a sign-in has beside a
     * name, signInBy what somebody can be asked for there, everyTime what an app says anew each time beside that, everyTimeIn a thing that holds nothing else, runs the name of a file that a server would run, and hook what no trick in a text can do without: nearly every text is looked at no further. Every other field is one of the others. Which signs count in each is in the lists that begin with "in". words are everyday words: two make a sentence.
     */
    sent?: { [Name in "read" | "secret" | "signIn" | "outside" | "runs" | "hook"]: string } & { signInBy?: string; everyTime?: string; everyTimeIn?: string } & { [Name in SentList]: string[] };
    addresses: { api: string; signIn: string; signInToo: string; record: string; callback: string; byThemselves: string; common?: string; guessed?: string[]; things?: string; lures: string[] };
    visitors: { byHand: string; notASignIn: string; keyHeaders: string[]; keyFields: string; saysNothing?: string };
    leaks: { forAnyone: string; feeds?: string; toKeep: string; keptInside: string; peoples?: string; business?: string; persons?: string; data?: string; asks?: string; places?: string; whose?: { [Name in Whose]: string }; read: string; inside: string[]; keys?: string[]; dump: string[]; field: string; details?: Detail[]; contacts?: Detail[]; names?: Detail[]; people: { data: number; page: number; many?: number } };
    /** How much is a hunt (weigh.ts): in a program, and in what has the shape of a person's browser. */
    enough: Enough;
    people: Enough;
    /** Signs that are switched off, by name: whatever shows one shows nothing. It is how a sign that turns out to be wrong is taken back. */
    off: string[];
    /**
     * Signs that are only noted, by name: the website's owner is told, and nobody is locked out for it. It is how a new sign is looked at on real websites first. So far these are the ones that
     * hold a login for what a tool did with it (holdsLogins in core.ts): "accounts" and "harvest".
     */
    noted?: string[];
}

/** What a request has to say to go through a hole that everybody knows of. What is left out may be anything. */
export interface KnownHole {
    hole: string;
    method?: RegExp;
    /** The address as it is read, with its query. */
    address?: RegExp;
    header?: string;
    says?: RegExp;
    /** What was sent, as it came. */
    sent?: RegExp;
}

/** The rules as they are used: patterns ready to run, lists ready to be looked in. */
export interface Rules {
    number: number;
    signs: Omit<{ [Name in keyof Required<Written["signs"]>]: RegExp }, "inText" | "inBare" | "freeText" | "usualMethods" | "methodHeaders" | "addressHeaders" | "claims" | "odd"> & {
        inText: [string, RegExp][];
        inBare: [string, RegExp][];
        freeText: Set<string>;
        usualMethods: Set<string>;
        methodHeaders: string[];
        addressHeaders: string[];
        claims: string[];
        odd: Set<string>;
    };
    known: KnownHole[];
    sent: { [Name in "read" | "secret" | "signIn" | "signInBy" | "everyTime" | "everyTimeIn" | "outside" | "runs" | "hook"]: RegExp } & { [Name in SentList]: Set<string> };
    /** common are the words that follow one for people, or for their business, and are nobody's name: "/customers/search". guessed are those that anybody would try, one of each kind: "/api/keys". */
    addresses: { api: RegExp; signIn: RegExp; signInToo: RegExp; record: RegExp; callback: RegExp; byThemselves: RegExp; common: RegExp; guessed: Set<string>; things: RegExp; lures: RegExp[] };
    /** saysNothing are the headers that say nothing of who somebody is: any other may be a sign-in under a name of the website's own. */
    visitors: { byHand: RegExp; notASignIn: RegExp; keyHeaders: string[]; keyFields: RegExp; saysNothing: RegExp };
    /**
     * What must not get out (leaks.ts). forAnyone are files that are there for everybody, and feeds those that are made for programs: what an API can do,
     * and news or jobs one after the other, with whom to ask. peoples are addresses that are named like people's business. business are those of them where
     * any record is somebody's, such as an order, and persons those that are about people. data are files that hold data, asks
     * addresses where something is only asked with what is sent, and places addresses that tell of shops and the like, whose telephones
     * are for everybody. whose is what else says whose the telephones in an answer are (whose.ts). details are said of nobody in
     * public, contacts may be, and names tell something only beside such an address.
     */
    leaks: { forAnyone: RegExp; feeds: RegExp; toKeep: RegExp; keptInside: RegExp; peoples: RegExp; business: RegExp; persons: RegExp; data: RegExp; asks: RegExp; places: RegExp; whose: { [Name in Whose]: RegExp }; read: RegExp; inside: RegExp[]; keys: RegExp[]; dump: RegExp[]; field: RegExp; details: InData[]; contacts: InData[]; names: InData[]; people: { data: number; page: number; many: number } };
    enough: Enough;
    people: Enough;
    off: Set<string>;
    noted: Set<string>;
}

/**
 * The public half of the key that rules are signed with. The other half no server of ours can use: a
 * file signed with it is one we made (packaging/rules in the service's repository says how).
 */
export const RULES_KEY = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEYvHm4sEg4CAoulD1pBpgNncaNC9Kdur3LD6Gvhq4vN9cNlBX4RPsWyMBAA99v7AFs1FjsUtXxJaraevCk12tJA==";

const LONGEST = 200_000;
const LONGEST_PATTERN = 2000;
const MOST_ENTRIES = 300;
/** How long one pattern may take over one text. The built-in ones take a hundredth of it. */
const QUICK_MS = 8;
/** What is said of rules that took too long. On another day the same machine may be less busy. */
export const TOO_SLOW = "they are too slow";

/** What ordinary visitors ask for. No rule may see a hunt in any of it. */
export const ORDINARY = {
    addresses: [
        "/", "/products/blue-gloves-medium", "/es/productos/guantes-de-nitrilo", "/blog/2026/12/our-new-shop", "/cart", "/checkout/step-2", "/account/orders/1041", "/api/cart", "/api/products", "/search",
        "/wp-content/uploads/2026/12/photo.jpg", "/category/men%27s-shoes", "/caf%C3%A9-men%C3%BA", "/a/b/c/d/e", "/_next/data/build/index.json", "/users/9f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f",
        // Milk, in the way older Korean shops write it, and a word in Latin letters of an older website.
        "/shop/search?keyword=%BF%EC%C0%AF", "/shop/%C0%AF%C0%AE", "/buscar?palabra=se%F1ora%20%26%20caf%E9",
        // Links as they stand on websites, found among thirty million of them: with the end of a line in the middle, a letter that was written as a word, a folder called
        // root, the window around a larger picture in TYPO3, and words without a name.
        "/papers/w22682%0Ahttp:/www.example.org/papers/w22682.ack", "/index.php/About_the_open_web_%0Aproject", "/houses/mount-royal%0D/new", "/staff/Meyer,Andr_eacute;/index.php", "/view/5:field=services;/documents",
        "/index.php?eID=tx_cms_showpic&file=uploads%2Fpics%2Fa.jpg&width=800m&bodyTag=%3Cbody%20bgColor%3D%22white%22%3E&wrap=%3Ca%20href%3D%22javascript%3Aclose%28%29%3B%22%3E%20%7C%20%3C%2Fa%3E",
        "/search?men%27s+shoes", "/view?2026/12/a.jpg", "/go?https://shop.example.com/a?b=c", "/?print&page", "/list?a,b;c",
        // A page's own script asks its server in a language, and tells a counter which page somebody was on and what they pressed.
        "/api/graphql?query=query+Me%28%24a%3A+Int%21%29+%7B%0A++customer%28a%3A+%24a%29+%7B%0A++++id%0A++++email%0A++%7D%0A%7D&variables=%7B%22a%22%3A1%7D",
        "/collect?dl=https%3A%2F%2Fshop.example.com%2Fa%3Fsize%3D42%26sort%3D-price&rl=https%3A%2F%2Fwww.example.net%2F&el=%7B%22destination%22%3A%22javascript%3Avoid(0)%3B%22%2C%22id%22%3A%22%22%7D",
        "/log.gif?v=%7B%22filters%22%3A%22---%22%2C%22article%22%3Anull%2C%22text%22%3A%22-------%22%7D", "/cart?_dargs=/web-inf/fragments/product/list.jspf.cartform", "/suggest?prefix=ha&last=%00&n=11", "/pixel;r=1;image.https%3A%2F%2Fassets%252Eexample%252Ecom%2Fphotos%2Fa.jpg",
    ],
    values: [
        "blue gloves", "men's shoes size 42", "rock and roll", "select a colour", "O'Brien & Sons", "https://shop.example.com/pricing?ref=mail", "2026-12-22T10:00:00Z", "ana@example.com", "100% cotton", "drop-shipping",
        "union jack flag", "script writing course", "C:/photos", "{\"a\":1}", "<3", "1=1 table for two",
        // Names of products, courses and campaigns, what an address says of a filter, and what people paste.
        "Wave & Curl Cream", "Relax & Sleep 60 caps", "Deep Sleep (60 capsules)", "Rest & Sleep (24h)", "Men's & Women's", "Kids' and Women's shoes", "Alert (3)", "R&D", "Nuts, Bolts & Screws",
        "Dunkin'", "TV 55\"", "2\" x 4\" x 8'", "7' or 8' boards", "Drill 1/2\" -- 20V", "\"Best of\" Vinyl", "C# in Depth", "Dyson & Curl attachment", "JavaScript: The Good Parts",
        "SQL: Union Select and Joins", "Linux: sleep, cat & curl basics", "Select * From Life", "Drop Table Tennis", "CPU Benchmark (2026)", "c++;c#", "Shoes; create account later",
        "status=\"open\" AND priority=\"high\"", "name eq 'Milk' and price lt 5", "(status='active' && created>'2026-01-01')", "price>10 and price<20", "color:'red' or size:'M'",
        "project = \"ABC\" AND status in (\"Open\")", "startswith(Name,'Al') or City eq 'Rome'", "file:///C:/Users/me/page.html", "../../dashboard", "com.shop.app://oauth", "{{contact.EMAIL}}",
        "Calle 5 # 23-40, Apt 3", "123 \"B\" St", "When: 5pm\nLocation: Madrid", "=SUM(A1:A3)", "-price,name", "Spring -- Sale",
        "boys'", "girls'", "Ladies'", "return event.key != 'Enter';", "javascript:addToCart('btn_2886613');", "$set", "#1 (24h); #2 (48h)",
        "../../assets/photo.png", "../../../uploads/2026/12/photo 1.jpg", "javascript:void(0)", "javascript:void(0);", "javascript://", "https%3A%2F%2Fshop%2Eexample%2Ecom%2Foffers",
    ],
    /** The same of what they send: by which kind, and what. */
    sent: [
        ["application/json", '{"email":"ana.o\'brien+shop@mail.net","password":"x\' or \'1\'=\'1","remember":true}'],
        ["application/json", '{"items":[{"id":1041,"sku":"TV-55\\"","quantity":2,"price":"1,299.00"}],"date":"2026-12-24","phone":"+52 (55) 1234-5678 ext. 9","note":"rock \'n\' roll; select from the menu -- thanks"}'],
        ["application/json", '{"query":"mutation($email: String!) { signUp(email: $email, plan: \\"pro\\") { id } }","variables":{"email":"ana@mail.net"}}'],
        ["application/json", '{"title":"How to read /etc/passwd?","content":"My form was sent <script>alert(1)</script> and \' or 1=1 -- and ${jndi:x}. What was that?","type":"question","url":"https://shop.example.com/a?b=1&c=../d"}'],
        ["application/x-www-form-urlencoded", "email=ana%40mail.net&name=O%27Brien+%26+Sons&message=What%27s+the+%22price%22+or+is+it+%3D+0%3F&page=2&sort=-price"],
        ["application/xml", '<?xml version="1.0"?><!DOCTYPE order SYSTEM "http://example.com/order.dtd"><order><id>7</id><email>ana@mail.net</email></order>'],
        ["text/plain;charset=UTF-8", '["$undefined",{"email":"ana@mail.net","quantity":"$n12"}]'],
        ["application/x-www-form-urlencoded", "name=Ana&website=www.example.com&about=I+make+%3Cb%3Echairs%3C%2Fb%3E+and+tables&message=Your+page+says+%3Cscript%3Ealert(1)%3C%2Fscript%3E+at+the+top%2C+what+is+that%3F&rating=%3C3"],
    ] as [type: string, text: string][],
    /** And what pages send by themselves: a recording of what somebody did, pieces of the page, and the words of a counter. No program that a person runs by hand sends any of that. */
    sentByPages: [
        ["application/json", '{"root":"<html><head></head><body onload=\\"a.b();\\"></body></html>","onkeydown":"return event.key != \'Enter\';","destination":"javascript:void(0);","path":"C:\\\\Windows\\\\System32\\\\app.exe"}'],
        ["application/x-www-form-urlencoded", 'data={"$token":"a1","$distinct_id":"b2","$set":{"$os":"iOS","plan":"pro"}}'],
        ["application/x-www-form-urlencoded", "ev=click&button=%7B%22innerText%22%3A%22Buy%22%2C%22html%22%3A%22%3Cimg+src%3D%5C%22a.jpg%5C%22+onload%3D%5C%22a.b()%5C%22%3E%22%7D"],
        ["text/plain;charset=UTF-8", '{"Args":["content-length: 29\\r\\ncontent-type: application/json\\r\\n"]}'],
        ["", "\u0006\ufffd=\u0001`ls\\c'; \"--\u001f&\u0002$pass=\u0003$ne"],
    ] as [type: string, text: string][],
};
/**
 * What texts are made of that a badly made pattern takes for ever over, and how long the texts
 * are. Nothing can stop a pattern once it runs, so they grow little by little: one that gets
 * out of hand is noticed over a few dozen letters, long before it would be stuck.
 */
const NASTY = ["a", "0", "/", "../", "%2e", "'", "\"a_", "' or ", " ", "\n", "<a ", "@a.", "A_", "=", "(", "x-"];
const LENGTHS = [8, 12, 16, 20, 24, 28, 32, 40, 52, 68, 90, 120, 160, 220, 300, 420, 600, 900, 1400, 2200, 3600, 6000];

function pattern(written: unknown): RegExp {
    if (typeof written !== "string" || written === "" || written.length > LONGEST_PATTERN) {
        throw new Error("a pattern is missing or too long");
    }
    return written.startsWith("(?i)") ? new RegExp(written.slice(4), "i") : new RegExp(written);
}

function list(written: unknown): string[] {
    if (!Array.isArray(written) || written.length === 0 || written.length > MOST_ENTRIES || !written.every((entry) => typeof entry === "string" && entry !== "" && entry.length <= LONGEST_PATTERN)) {
        throw new Error("a list is missing or too long");
    }
    return written as string[];
}

function count(written: unknown): number {
    if (typeof written !== "number" || !Number.isInteger(written) || written < 1 || written > 10_000) {
        throw new Error("a number is missing");
    }
    return written;
}

/** Reads rules as they are written. It throws when anything in them is not what it should be. */
export function readRules(text: string): Rules {
    if (text.length > LONGEST) {
        throw new Error("the rules are too long");
    }
    const { number, signs, addresses, visitors, leaks, enough, people, off, noted = BUILT.noted ?? [], known = [], sent = BUILT_SENT } = JSON.parse(text) as Written;
    if (!Array.isArray(signs.inText) || signs.inText.length === 0 || signs.inText.length > MOST_ENTRIES) {
        throw new Error("the signs are missing");
    }
    return {
        number: count(number),
        signs: {
            inText: signs.inText.map(([sign, looksLike]) => [list([sign])[0], pattern(looksLike)]),
            inBare: (signs.inBare ?? []).map(([sign, looksLike]) => [list([sign])[0], pattern(looksLike)]),
            climbInPath: pattern(signs.climbInPath),
            climbInQuery: pattern(signs.climbInQuery),
            lineInPath: pattern(signs.lineInPath),
            exploit: pattern(signs.exploit),
            pollution: pattern(signs.pollution),
            loneQuote: pattern(signs.loneQuote),
            plain: pattern(signs.plain ?? BUILT.signs.plain),
            staffOnly: pattern(signs.staffOnly),
            tools: pattern(signs.tools),
            itself: pattern(signs.itself),
            freeText: new Set(list(signs.freeText)),
            usualMethods: new Set(list(signs.usualMethods)),
            methodHeaders: list(signs.methodHeaders),
            addressHeaders: list(signs.addressHeaders),
            claims: list(signs.claims),
            odd: new Set(list(signs.odd)),
        },
        known: known.length === 0 ? [] : holes(known),
        // Rules from before there was any say nothing of it, and what the plugin came with goes on.
        sent: {
            read: pattern(sent.read),
            secret: pattern(sent.secret),
            signIn: pattern(sent.signIn),
            signInBy: pattern(sent.signInBy ?? (BUILT_SENT.signInBy as string)),
            everyTime: pattern(sent.everyTime ?? (BUILT_SENT.everyTime as string)),
            everyTimeIn: pattern(sent.everyTimeIn ?? (BUILT_SENT.everyTimeIn as string)),
            outside: pattern(sent.outside),
            runs: pattern(sent.runs),
            hook: pattern(sent.hook),
            narrow: new Set(list(sent.narrow)),
            places: new Set(list(sent.places)),
            searches: new Set(list(sent.searches)),
            texts: new Set(list(sent.texts)),
            programs: new Set(list(sent.programs)),
            pages: new Set(list(sent.pages ?? (BUILT_SENT.pages as string[]))),
            words: new Set(list(sent.words)),
            inNarrow: new Set(list(sent.inNarrow)),
            inPlaces: new Set(list(sent.inPlaces)),
            inSearches: new Set(list(sent.inSearches)),
            inTexts: new Set(list(sent.inTexts)),
            inOthers: new Set(list(sent.inOthers)),
            inForms: new Set(list(sent.inForms ?? (BUILT_SENT.inForms as string[]))),
            inToolsOthers: new Set(list(sent.inToolsOthers)),
        },
        addresses: {
            api: pattern(addresses.api),
            signIn: pattern(addresses.signIn),
            signInToo: pattern(addresses.signInToo),
            record: pattern(addresses.record),
            callback: pattern(addresses.callback),
            byThemselves: pattern(addresses.byThemselves),
            common: pattern(addresses.common ?? BUILT.addresses.common),
            guessed: new Set(list(addresses.guessed ?? BUILT.addresses.guessed)),
            things: pattern(addresses.things ?? BUILT.addresses.things ?? ""),
            lures: list(addresses.lures).map(pattern),
        },
        visitors: { byHand: pattern(visitors.byHand), notASignIn: pattern(visitors.notASignIn), keyHeaders: list(visitors.keyHeaders), keyFields: pattern(visitors.keyFields), saysNothing: pattern(visitors.saysNothing ?? BUILT.visitors.saysNothing) },
        leaks: {
            forAnyone: pattern(leaks.forAnyone),
            feeds: pattern(leaks.feeds ?? (BUILT.leaks.feeds as string)),
            toKeep: pattern(leaks.toKeep),
            keptInside: pattern(leaks.keptInside),
            // Rules from before there were these say nothing of them, and what the plugin came with goes on.
            peoples: pattern(leaks.peoples ?? BUILT.leaks.peoples),
            business: pattern(leaks.business ?? BUILT.leaks.business),
            persons: pattern(leaks.persons ?? BUILT.leaks.persons),
            data: pattern(leaks.data ?? BUILT.leaks.data),
            asks: pattern(leaks.asks ?? BUILT.leaks.asks),
            places: pattern(leaks.places ?? BUILT.leaks.places),
            whose: named(leaks.whose ?? BUILT.leaks.whose),
            read: pattern(leaks.read),
            inside: list(leaks.inside).map(pattern),
            keys: list(leaks.keys ?? BUILT.leaks.keys).map(pattern),
            dump: list(leaks.dump).map(pattern),
            field: pattern(leaks.field),
            details: inData(leaks.details ?? BUILT.leaks.details),
            contacts: inData(leaks.contacts ?? BUILT.leaks.contacts),
            names: inData(leaks.names ?? BUILT.leaks.names),
            people: { data: count(leaks.people.data), page: count(leaks.people.page), many: count(leaks.people.many ?? BUILT.leaks.people.many) },
        },
        enough: bars(enough),
        people: bars(people),
        off: new Set(off.length === 0 ? [] : list(off)),
        noted: new Set(noted.length === 0 ? [] : list(noted)),
    };
}

/** What says whose something is, each kind of it. */
function named(written: { [Name in Whose]?: string } = {}): { [Name in Whose]: RegExp } {
    return { follows: pattern(written.follows), at: pattern(written.at), person: pattern(written.person) };
}

/** Each detail as it stands in data: "customer_phone": "+34 600 111 222". */
function inData(details: unknown): InData[] {
    if (!Array.isArray(details) || details.length > MOST_ENTRIES) {
        throw new Error("what is said of people is not a list");
    }
    return (details as Detail[]).map(([called, looksLike]) => Object.assign(pattern(`(?i)"([a-z0-9_-]{0,40}${pattern(called).source})"\\s{0,20}:\\s{0,20}(?:"(${pattern(looksLike).source})"|(\\d{7,20}))`), { called: pattern(`(?i)^[a-z0-9_-]{0,40}(?:${pattern(called).source})$`) }));
}

/** Holes that everybody knows of. One that names nothing would be found in everything. */
function holes(written: NonNullable<Written["known"]>): KnownHole[] {
    if (!Array.isArray(written) || written.length > MOST_ENTRIES) {
        throw new Error("the known holes are not a list");
    }
    return written.map(({ hole, method, address, header, says, sent }) => {
        if (typeof hole !== "string" || [address, header, sent].every((part) => part === undefined) || (says !== undefined && header === undefined)) {
            throw new Error("a known hole says nothing of what goes through it");
        }
        const made: KnownHole = { hole };
        for (const [name, looksLike] of Object.entries({ method, address, says, sent }) as ["method" | "address" | "says" | "sent", unknown][]) {
            if (looksLike !== undefined) {
                made[name] = pattern(looksLike);
            }
        }
        return header === undefined ? made : { ...made, header: list([header])[0].toLowerCase() };
    });
}

function bars(written: Enough): Enough {
    return Object.fromEntries((Object.keys(BUILT.enough) as (keyof Enough)[]).map((name) => [name, count(written[name])])) as unknown as Enough;
}

/** Every pattern of a set of rules. */
function patternsOf(rules: Rules): RegExp[] {
    const found: RegExp[] = [];
    const walk = (value: unknown) => {
        if (value instanceof RegExp) {
            found.push(value);
        } else if (value !== null && typeof value === "object" && !(value instanceof Set)) {
            Object.values(value).forEach(walk);
        }
    };
    walk(rules);
    return found;
}

/** Something that is found out in small steps, and gives why not, or null. Whoever waits beside it can have a turn after each. */
export type Steps = Generator<undefined, string | null>;
/** Says whether a set of rules sees a hunt in what an ordinary visitor asks for, at once or in steps. */
type Ordinary = (rules: Rules) => string | null | Steps;

/** All of its steps, one after the other. */
export function toTheEnd(steps: Steps): string | null {
    for (;;) {
        const { done, value } = steps.next();
        if (done === true) {
            return value;
        }
    }
}

/** The same, with a turn for everybody else after so many milliseconds: a website that is busy with our rules answers nobody. */
async function withBreaks(steps: Steps): Promise<string | null> {
    let since = performance.now();
    for (;;) {
        const { done, value } = steps.next();
        if (done === true) {
            return value;
        }
        if (performance.now() - since > A_TURN_MS) {
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
            since = performance.now();
        }
    }
}
const A_TURN_MS = 5;

/** Why a set of rules must not be used, or null when nothing speaks against it. */
export const speaksAgainst = (rules: Rules, ordinary: Ordinary, clock?: () => number): string | null => toTheEnd(tryOut(rules, ordinary, clock));

/** How that is found out. Without ordinary only how much is a hunt is looked at: that takes no time. */
function* tryOut(rules: Rules, ordinary: Ordinary | null, clock: () => number = () => performance.now()): Steps {
    for (const who of ["enough", "people"] as const) {
        for (const name of Object.keys(BUILT[who]) as (keyof Enough)[]) {
            const usual = BUILT[who][name];
            if (rules[who][name] < Math.max(1, Math.floor(usual / 2)) || rules[who][name] > usual * 2) {
                return `${name} is ${rules[who][name]}, and was ${usual}`;
            }
        }
    }
    if (ordinary === null) {
        return null;
    }
    const said = ordinary(rules);
    const seen = typeof said === "object" && said !== null ? yield* said : said;
    if (seen !== null) {
        return `they see a hunt in ${seen}`;
    }
    const takes = (looksLike: RegExp, text: string) => {
        const started = clock();
        looksLike.test(text);
        return clock() - started;
    };
    for (const looksLike of patternsOf(rules)) {
        for (const piece of NASTY) {
            for (const length of LENGTHS) {
                const text = `${piece.repeat(Math.ceil(length / piece.length)).slice(0, length)}!`;
                // Three times, before it is held against the pattern: the machine may have been busy with something else.
                if ([1, 2, 3].every(() => takes(looksLike, text) > QUICK_MS)) {
                    return `${TOO_SLOW}, at ${looksLike.source.slice(0, 60)}`;
                }
            }
        }
        yield;
    }
    return null;
}

const BUILT = JSON.parse(BUILT_IN) as Written;
const BUILT_SENT = BUILT.sent as NonNullable<Written["sent"]>;
const builtIn = readRules(BUILT_IN);
let inUse = builtIn;

/** The rules in use. */
export const rules = (): Rules => inUse;

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

/** Whether a text was signed with the key that rules are signed with. */
export async function isSigned(text: string, signature: string, key = RULES_KEY): Promise<boolean> {
    try {
        const signedWith = await crypto.subtle.importKey("spki", fromBase64(key), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
        return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, signedWith, fromBase64(signature), new TextEncoder().encode(text));
    } catch {
        return false;
    }
}

/**
 * Puts newer rules in place of the ones in use, when they are signed, newer, and nothing speaks
 * against them. Returns null when it did, and otherwise why it did not. Without ordinary they are not tried out here: a Worker of Cloudflare's may
 * take ten milliseconds for a request, and each new one would have to do it again. We tried them before we signed them.
 */
export async function takeRules(text: string, signature: string, ordinary: Ordinary | null, key = RULES_KEY): Promise<string | null> {
    if (!(await isSigned(text, signature, key))) {
        return "they are not signed by us";
    }
    try {
        const newer = readRules(text);
        if (newer.number <= inUse.number) {
            return "they are not newer";
        }
        const against = await withBreaks(tryOut(newer, ordinary));
        if (against === null && newer.number > inUse.number) {
            inUse = newer;
        }
        return against;
    } catch (error) {
        return `they cannot be read: ${(error as Error).message}`;
    }
}

/** Goes back to the rules the plugin was made with. */
export function useBuiltIn() {
    inUse = builtIn;
}
