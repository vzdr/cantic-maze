// What somebody is signed in with. Whoever is taken for somebody else here would be shut out for them, so most of this is about what is NOT followed: what
// several people have, what stays when somebody signs in anew, what somebody could guess, and what was made for another.

import { describe, expect, it } from "vitest";

import { createLogins, isDrawn, longMarkOf, nameTyped, signsInAs, type Thing, thingsIn, thingsSaid, thingsSet } from "../src/logins.js";

const URL_OF_IT = new URL("https://shop.example.com/api/orders");
const MINUTE = 60_000;

let drawn = 0;
/** Another value every time, as a website draws them: nobody guesses it. */
function draw(length = 32): string {
    drawn++;
    let [text, seed] = ["", longMarkOf(`drawn ${drawn}`)];
    while (text.length < length) {
        text += "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[seed % 62];
        seed = longMarkOf(`${seed} ${text.length}`);
    }
    return `a1B${text.slice(3)}`;
}

const shows = (headers: Record<string, string>, url = URL_OF_IT) => thingsIn(new Headers(headers), url);
/** Somebody shows cookies: "session=…". */
const cookies = (...pairs: string[]) => shows({ cookie: pairs.join("; ") });
const bearer = (value: string) => shows({ authorization: `Bearer ${value}` });
const sets = (...pairs: string[]) => thingsSet(pairs.map((pair) => `${pair}; Path=/; HttpOnly`), true);
const says = (what: Record<string, unknown>) => thingsSaid("application/json", JSON.stringify(what));

function start() {
    const clock = { at: 1_800_000_000_000 };
    const logins = createLogins(() => clock.at);
    /** Somebody signs in, some minutes after whoever came before. */
    const signsIn = (who: string, out: Thing[], shown: Thing[] = []) => {
        clock.at += MINUTE;
        return logins.signsIn(shown, out, who, true);
    };
    /** Strangers come by, and each is handed a cookie of their own. */
    const strangers = (many: number, name: string) =>
        Array.from({ length: many }, () => {
            const pair = `${name}=${draw()}`;
            logins.handsOut([], sets(pair));
            return pair;
        });
    const idOf = (shown: Thing[]) => logins.signInOf(shown)?.id;
    return { clock, logins, signsIn, strangers, idOf };
}

describe("what nobody can guess", () => {
    it("is a long row that was drawn, and nothing that somebody would write", () => {
        for (const value of [draw(), "3f2b8c1e-5d47-4a90-9c36-7e1f0b2d8a54", "0123456789abcdef0123456789abcdef", "s%3AqWeRtYuIoPaSdFgHjKlZ.x", `ana|1800000000|${draw(43)}|${draw(43)}`, "QWErtyUIOpasDFGhjkLZXcvbNM"]) {
            expect(isDrawn(value), value).toBe(true);
        }
        for (const value of ["", "demo-customer", "demo-customer-ana", "logged-in", "true", "a".repeat(40), "1".repeat(40), "20261226200500123456789", "ana@mail.example", "the-quick-brown-fox-jumps-over", "en-GB,en;q=0.9,es;q=0.8,de;q=0.7"]) {
            expect(isDrawn(value), value).toBe(false);
        }
    });

    it("is all that counts of what a request shows, wherever it stands", () => {
        const [one, two, three, four] = [draw(), draw(), draw(), draw()];
        const shown = shows({ cookie: `theme=dark; session=${one}; csrf_token=${draw()}; _ga=GA1.1.1234567890.1700000000; lang=es`, authorization: `Bearer ${two}`, "x-api-key": three }, new URL(`https://shop.example.com/api/orders?token=${four}&page=${draw()}`));
        expect(shown.map(({ text }) => text)).toEqual([one, two, three, four]);
        // A name and a password are no sign-in that the website handed out.
        expect(shows({ authorization: `Basic ${btoa(`ana:${draw()}`)}` })).toEqual([]);
        expect(shows({})).toEqual([]);
    });

    it("is the same however it is written in a cookie", () => {
        const value = `${draw()}+/=`;
        const marks = [value, `"${value}"`, encodeURIComponent(value)].map((written) => cookies(`session=${written}`)[0].mark);
        expect(new Set(marks).size).toBe(1);
        expect(cookies("session=%E0%A4%A").length, "what cannot be read is left as it is").toBe(0);
        expect(cookies(`session=${draw()}%`)).toHaveLength(1);
    });
});

describe("what the website hands out to somebody who signs in", () => {
    it("is theirs from the first on, where it is one thing alone", () => {
        const { signsIn, idOf } = start();
        const session = `session=${draw()}`;
        const signIn = signsIn("ana", sets(session));
        expect([signIn?.isNamed, idOf(cookies(session))]).toEqual([true, signIn?.id]);
        expect(idOf(cookies(session, `theme=${draw()}`, `another=${draw()}`)), "whatever else is shown").toBe(signIn?.id);
        // The same where it is said in the answer, and shown in a header after that.
        const said = draw();
        expect(signsIn("luis", says({ token: said, user: { name: "Luis" } }))?.id).toBe(idOf(bearer(said)));
        expect(idOf(cookies(`kept-by-the-page=${said}`)), "or by a script on the page, in a cookie").toBe(idOf(bearer(said)));
        expect(idOf(bearer(draw()))).toBeUndefined();
    });

    it("is nobody's, where nobody said who they are: everybody who knows the password may be given the same", () => {
        const { logins, clock, idOf } = start();
        const gate = `gate=${draw()}`;
        clock.at += MINUTE;
        expect(logins.signsIn([], sets(gate), "", true)?.isNamed).toBe(false);
        expect(idOf(cookies(gate))).toBeUndefined();
    });

    it("is followed only where all of it is shown, where several cookies came with it: one of them may be a whole company's", () => {
        const { signsIn, idOf } = start();
        const [session, company] = [`session=${draw()}`, `company=${draw()}`];
        const signIn = signsIn("max", sets(session, company));
        expect(idOf(cookies(session, company))).toBe(signIn?.id);
        // A colleague of his, who signed in before the website was started again, and one who is signed out.
        expect(idOf(cookies(`session=${draw()}`, company))).toBeUndefined();
        expect(idOf(cookies(company))).toBeUndefined();
        expect(idOf(cookies(session)), "nobody knows yet which of the two it is").toBeUndefined();
    });

    it("takes no more than what is another one every time, once that was seen: what stays when somebody signs in anew is no sign-in", () => {
        const { signsIn, idOf } = start();
        const [first, company] = [`session=${draw()}`, `company=${draw()}`];
        signsIn("max", sets(first, company));
        // The website says the company once more, or says nothing of it.
        for (const more of [[company], []]) {
            const next = `session=${draw()}`;
            signsIn("max", sets(next, ...more), cookies(first, company));
            const [hers, theirs] = [`session=${draw()}`, `company=${draw()}`];
            const signIn = signsIn("eva", sets(hers, theirs));
            for (const beside of [[], [theirs], [company], [`company=${draw()}`]]) {
                expect(idOf(cookies(hers, ...beside)), `with ${beside.length} beside it`).toBe(signIn?.id);
            }
            expect(idOf(cookies(theirs)), "a company is nobody").toBeUndefined();
        }
    });

    it("is followed still where somebody signs in to another part of the website beside it", () => {
        const { signsIn, idOf } = start();
        const [first, second, staff] = [`session=${draw()}`, `session=${draw()}`, `staff=${draw()}`];
        signsIn("ana", sets(first));
        const signIn = signsIn("ana", sets(second), cookies(first));
        signsIn("ana", sets(staff), cookies(second));
        expect(idOf(cookies(second)), "it is changed whenever she signs in as a customer").toBe(signIn?.id);
    });

    it("is nobody's where it was handed out twice, whoever was handed it", () => {
        const { signsIn, idOf, logins } = start();
        const all = `access=${draw()}`;
        const first = signsIn("ana", sets(all));
        expect(idOf(cookies(all)), "nobody could know").toBe(first?.id);
        signsIn("luis", sets(all));
        expect(idOf(cookies(all)), "the same for somebody else: it is what everybody is given").toBeUndefined();
        const other = `access=${draw()}`;
        signsIn("eva", sets(other));
        expect(idOf(cookies(other)), "nor is anything else by that name").toBeUndefined();
        // A demo that anybody may sign in to, with a token that is made from its name and password.
        const forAll = draw();
        signsIn("demo", says({ token: forAll }));
        signsIn("demo", says({ token: forAll }));
        expect(idOf(bearer(forAll)), "there may be twenty people in it").toBeUndefined();
        // And a cookie that strangers are given too.
        const place = `place=${draw()}`;
        logins.handsOut([], sets(place));
        signsIn("max", sets(place));
        expect(idOf(cookies(place))).toBeUndefined();
    });

    it("is theirs all the same where they pressed twice: a token has the second in it when it was made", () => {
        const { logins, clock, idOf } = start();
        const token = draw();
        for (const _ of [1, 2]) {
            clock.at += 400;
            logins.signsIn([], says({ token }), "ana", true);
        }
        expect(idOf(bearer(token))).toBeDefined();
        logins.signsIn([], says({ token }), "luis", true);
        expect(idOf(bearer(token)), "but not where it was somebody else").toBeUndefined();
    });

    it("is nobody's where it was in use before it was handed out", () => {
        const { logins, signsIn, idOf } = start();
        const [token, company] = [draw(), `company=${draw()}`];
        // Her app has shown it for weeks, and the website gives her what it gives no stranger. Then a thief signs in with her password, and is handed the very same.
        logins.takes(shows({ authorization: `Bearer ${token}`, cookie: company }));
        signsIn("ana", says({ token }));
        expect(idOf(bearer(token))).toBeUndefined();
        const session = `session=${draw()}`;
        const signIn = signsIn("max", sets(session, company));
        expect(idOf(cookies(session)), "of the two it is known at once which is whose").toBe(signIn?.id);
    });

    it("goes on where it is changed for another one, and begins anew with the next sign-in", () => {
        const { logins, signsIn, idOf } = start();
        const values = Array.from({ length: 4 }, () => `session=${draw()}`);
        const signIn = signsIn("ana", sets(values[0]));
        // Many a website hands out another one with every page.
        values.slice(1).forEach((value, nth) => logins.handsOut(cookies(values[nth]), sets(value)));
        // Two pages that are asked for at once may bring the same.
        logins.handsOut(cookies(values[2]), sets(values[3]));
        values.forEach((value) => expect(idOf(cookies(value))).toBe(signIn?.id));
        const anew = `session=${draw()}`;
        const second = signsIn("ana", sets(anew), cookies(values[3]));
        expect(second?.id).not.toBe(signIn?.id);
        expect(idOf(cookies(anew))).toBe(second?.id);
        expect(idOf(cookies(values[3])), "whoever has the old one still").toBe(signIn?.id);
    });

    it("is kept for those who come now and then, though others are handed another one with every answer", () => {
        const { logins, signsIn, idOf } = start();
        const seldom = `session=${draw()}`;
        const signIn = signsIn("ana", sets(seldom));
        let last = `session=${draw()}`;
        const often = signsIn("luis", sets(last));
        for (let nth = 0; nth < 12_000; nth++) {
            const next = `session=${draw()}`;
            logins.handsOut(cookies(last), sets(next));
            last = next;
        }
        expect([idOf(cookies(last)), idOf(cookies(seldom))]).toEqual([often?.id, signIn?.id]);
    });

    it("does not go on where two sign-ins are shown: a server may sign in itself, and ask for each of its customers", () => {
        const { logins, signsIn, idOf } = start();
        const [service, ana, luis] = [`service=${draw()}`, `session=${draw()}`, `session=${draw()}`];
        const [its, hers, his] = [signsIn("a server", sets(service)), signsIn("ana", sets(ana)), signsIn("luis", sets(luis))];
        // Were they all held by what the server is signed in with, one of its customers would be enough to have all of them shut out.
        expect([idOf(cookies(service, ana)), idOf(cookies(service, luis))]).toEqual([undefined, undefined]);
        const next = `session=${draw()}`;
        logins.handsOut(cookies(service, ana), sets(next));
        expect([idOf(cookies(next)), idOf(cookies(luis)), idOf(cookies(service))]).toEqual([hers?.id, his?.id, its?.id]);
    });

    it("may be nothing at all: then it is what the website had handed them when they first came, until somebody signs in anew with that", () => {
        const { signsIn, strangers, idOf } = start();
        const [number, another] = strangers(4, "session");
        expect(idOf(cookies(number)), "a stranger has no sign-in").toBeUndefined();
        const signIn = signsIn("ana", [], cookies(number));
        expect(idOf(cookies(number))).toBe(signIn?.id);
        signsIn("luis", [], cookies(another));
        // Whoever stole hers has the same number still, and so has her child, on her computer.
        signsIn("ana", [], cookies(number));
        expect([idOf(cookies(number)), idOf(cookies(another))], "by that nobody is told from anybody").toEqual([undefined, undefined]);
        // What the website never hands out may be anybody's, and so may one of which only a few were seen.
        expect(signsIn("eva", [], cookies(`of-another-website=${draw()}`))).toBeUndefined();
        const early = start();
        const [first] = early.strangers(2, "visit");
        expect(early.signsIn("eva", [], cookies(first))).toBeUndefined();
    });

    it("counts only for what came with the sign-in itself: a token that somebody has made may be for another, and a cookie that comes later for a whole company", () => {
        const { logins, signsIn, idOf } = start();
        const [session, tenant, made] = [`session=${draw()}`, `tenant=${draw()}`, draw()];
        const signIn = signsIn("ana", sets(session));
        logins.handsOut(cookies(session), sets(tenant));
        expect([idOf(cookies(session)), idOf(cookies(session, tenant)), idOf(cookies(tenant))]).toEqual([signIn?.id, signIn?.id, undefined]);
        logins.signsIn(cookies(session), says({ token: made }), "", true);
        expect(idOf(bearer(made))).toBeUndefined();
        expect(idOf(cookies(session))).toBe(signIn?.id);
    });

    it("is what the answer says and what its cookies are, whichever of the two is heard of first", () => {
        for (const isSaidFirst of [true, false]) {
            const { logins, idOf } = start();
            const [token, session] = [draw(), `session=${draw()}`];
            const parts = isSaidFirst ? [says({ token }), sets(session)] : [sets(session), says({ token })];
            const signIn = logins.signsIn([], parts[1], "ana", true, logins.signsIn([], parts[0], "ana", true));
            expect(idOf(bearer(token))).toBe(signIn?.id);
            expect(idOf(cookies(session))).toBe(signIn?.id);
            // Both of a token and of the one that it is changed for only the first is ever shown.
            const [access, refresh] = [draw(), draw()];
            expect(logins.signsIn([], says({ access_token: access, refreshToken: refresh }), "luis", true)?.id).toBe(idOf(bearer(access)));
        }
    });

    it("is told to others by the one thing that stands for it, and not at all where it takes several", () => {
        const { logins, signsIn } = start();
        const [session, company, token] = [`session=${draw()}`, `company=${draw()}`, draw()];
        signsIn("max", sets(session, company));
        expect(logins.soleOf(cookies(session, company))).toBeUndefined();
        signsIn("max", sets(`session=${draw()}`), cookies(session, company));
        expect(logins.soleOf(cookies(company, session))?.called).toBe("session");
        signsIn("eva", [...sets(`session=${draw()}`), ...says({ token })]);
        expect(logins.soleOf(bearer(token))?.text).toBe(token);
        expect(logins.soleOf(cookies(company))).toBeUndefined();
    });
});

describe("whoever is told from somebody else", () => {
    it("is so by what they were given for signing in, though both show the same company", () => {
        const { clock, logins, signsIn } = start();
        const company = `company=${draw()}`;
        const [ana, eve] = [`session=${draw()}`, `session=${draw()}`];
        signsIn("ana", sets(ana, company));
        signsIn("eve", sets(eve, company));
        const did = new Set(logins.givenOf(cookies(eve, company)));
        expect(logins.isKnownBefore(cookies(ana, company), clock.at + 1, did)).toBe(true);
        for (const shown of [cookies(eve, company), cookies(company), cookies(`session=${draw()}`, company), cookies(`made-up=${draw()}`), []]) {
            expect(logins.isKnownBefore(shown, clock.at + 1, did)).toBe(false);
        }
        expect(logins.isKnownBefore(cookies(ana, company), clock.at - 2 * MINUTE, did), "she signed in only after that").toBe(false);
        // It stays the same one while the website changes it for others.
        const next = `session=${draw()}`;
        logins.handsOut(cookies(eve), sets(next));
        expect(logins.isKnownBefore(cookies(next), clock.at + 1, did)).toBe(false);
    });

    it("is known from before still, whose token was changed for another one", () => {
        const { clock, logins, signsIn } = start();
        const [refresh, access] = [`refresh=${draw()}`, draw()];
        signsIn("ana", sets(refresh));
        const before = clock.at + 1;
        clock.at += 30 * MINUTE;
        logins.signsIn(cookies(refresh), says({ access_token: access }), "", true);
        expect(logins.isKnownBefore(bearer(access), before, new Set())).toBe(true);
        expect(logins.signedInAt(bearer(access))).toBe(clock.at);
        expect(logins.signedInAt(cookies(`made-up=${draw()}`))).toBe(Number.NEGATIVE_INFINITY);
    });

    it("is so since a time only by a sign-in that the website surely took", () => {
        const { clock, logins, signsIn } = start();
        const [before, tried, taken] = [`session=${draw()}`, `session=${draw()}`, `session=${draw()}`];
        signsIn("ana", sets(before));
        const since = (clock.at += MINUTE);
        // A wrong password, at a website that shows the page again for that.
        logins.signsIn([], sets(tried), "eve", false);
        logins.signsIn([], sets(taken), "luis", true);
        expect([before, tried, taken].map((one) => logins.isNewIn(cookies(one), since, since + 1))).toEqual([false, false, true]);
        expect(logins.isNewIn(cookies(taken), since, since), "that was before").toBe(false);
        expect(logins.isNewIn(cookies(taken), since, since + 1, new Set(logins.givenOf(cookies(taken)))), "it was shown with what was done").toBe(false);
    });

    it("is told by a cookie from before they signed in only where each visitor is handed another one, and was handed theirs once", () => {
        const { logins, strangers } = start();
        const [hers] = strangers(3, "visit");
        expect(logins.ownOf(cookies(hers))).toHaveLength(1);
        expect(logins.ownOf(cookies(`visit=${draw()}`)), "nobody saw that handed out").toEqual([]);
        // Two kinds of the same page are tried out, and every visitor is given one of them.
        const kinds = [draw(), draw(), draw(), draw()].map((kind) => `kind=${kind}`);
        kinds.forEach((kind) => logins.handsOut([], sets(kind)));
        expect(logins.ownOf(cookies(kinds[0]))).toHaveLength(1);
        logins.handsOut([], sets(kinds[1]));
        expect(logins.ownOf(cookies(kinds[0]))).toEqual([]);
        const [early] = strangers(2, "early");
        expect(logins.ownOf(cookies(early))).toEqual([]);
    });

    it("is not told by what came with a sign-in and may be a company's, though each that was seen had another", () => {
        const { logins, signsIn } = start();
        const [first] = Array.from({ length: 4 }, () => {
            const [session, company] = [`session=${draw()}`, `company=${draw()}`];
            signsIn("somebody", sets(session, company));
            return [session, company];
        });
        expect(logins.ownOf(cookies(...first)), "whoever has both").toHaveLength(1);
        expect(logins.ownOf(cookies(first[1])), "a colleague who is signed out").toEqual([]);
    });
});

describe("a key that stands in every page, or that a program was given", () => {
    it("is never a sign-in", () => {
        const { logins, idOf } = start();
        const key = draw();
        for (const shown of [shows({ "x-api-key": key }), bearer(draw()), shows({}, new URL(`https://shop.example.com/api/orders?api_key=${key}`))]) {
            logins.takes(shown);
            logins.takes(shown);
            expect([idOf(shown), logins.ownOf(shown), logins.givenOf(shown)]).toEqual([undefined, [], []]);
        }
    });
});

describe("the name that somebody typed to sign in", () => {
    const JSON_ = "application/json";
    const FORM = "application/x-www-form-urlencoded";

    it("is found in whatever form it is sent, and is never the password", () => {
        const border = "----x7";
        const parts = (fields: Record<string, string>) => `${Object.entries(fields).map(([name, value]) => `--${border}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`).join("")}--${border}--\r\n`;
        for (const [type, sent] of [
            [JSON_, '{"email":"ana@mail.example","password":"Secret-ana-1"}'],
            [JSON_, '{"user":{"password":"Secret-ana-1","email":"ana@mail.example"}}'],
            [JSON_, '{"data":{"attributes":{"password":"Secret-ana-1","userEmail":"ana@mail.example"}}}'],
            ["application/vnd.api+json", '{"credentials":[{"login":"ana@mail.example","secret":"Secret-ana-1"}]}'],
            [FORM, "email=ana%40mail.example&password=Secret-ana-1&remember=1"],
            [FORM, "user%5Bpassword%5D=Secret-ana-1&user%5Bemail%5D=ana%40mail.example"],
            [FORM, "log=ana%40mail.example&pwd=Secret-ana-1&wp-submit=Log+In"],
            [`multipart/form-data; boundary=${border}`, parts({ "1_email": "ana@mail.example", "1_password": "Secret-ana-1", "0": '["$K1"]' })],
            [FORM, "usuario=ana%40mail.example&clave=Secret-ana-1"],
            [JSON_, '{"contrasena":"Secret-ana-1","nombreUsuario":" ana@mail.example "}'],
        ]) {
            expect(nameTyped(type, sent), sent).toBe("ana@mail.example");
        }
        for (const field of ["dni", "DNI", "user_dni", "txt-nif", "nie", "rut", "rfc", "curp", "cpf", "cedula", "matricula", "codiceFiscale", "numero_documento", "num_documento", "documentNumber"]) {
            expect(nameTyped(FORM, `${field}=12345678Z&password=Secret-ana-1`), field).toBe("12345678Z");
        }
    });

    it("stands for all that somebody typed but the password, and says so where that may be something else", () => {
        for (const [sent, whose] of [
            ["company=acme&email=Ana%40Mail.example&password=x&csrf_token=abc&otp=1", "company=acme\nemail=ana@mail.example"],
            ["tipo_documento=dni&numero_documento=12345678Z&password=x", "tipo_documento=dni\nnumero_documento=12345678z"],
            ["brugernavn=Ana&password=x", "?brugernavn=ana"],
            ["department=north&password=x&_xsrf=abc", "?department=north"],
            ["password=x", ""], ["password=x&token=abc&remember=", ""],
            // A code that is typed by itself says nothing of who types it: each wrong one is a guess.
            ["code=123456", ""], ["brugernavn=ana", ""], ["", ""],
        ]) {
            expect(signsInAs(FORM, sent), sent).toBe(whose);
        }
        expect(signsInAs(JSON_, '{"data":{"kennitala":"1201743399","password":"x"}}')).toBe("?kennitala=1201743399");
    });

    it("is none where nobody says one", () => {
        for (const [type, sent] of [[JSON_, ""], [JSON_, "{"], [JSON_, "[]"], [JSON_, '{"password":"x"}'], [JSON_, '{"client_id":"app-1","client_secret":"x"}'], [JSON_, '{"email":" "}'], [FORM, "password=x"], ["text/plain", "hello"]]) {
            expect(nameTyped(type, sent), sent).toBe("");
        }
    });
});

describe("what is remembered of all that", () => {
    it("is only so much, and what is used stays", () => {
        const { logins, signsIn, idOf } = start();
        const [first, session] = [`session=${draw()}`, `session=${draw()}`];
        signsIn("first", sets(first));
        const signIn = signsIn("ana", sets(session));
        let latest = session;
        for (let nth = 0; nth < 12_000; nth++) {
            signsIn(`somebody ${nth}`, sets(`session=${draw(24)}`));
            if (nth % 3000 === 0) {
                // She goes on looking around, and is handed another one now and then.
                const next = `session=${draw()}`;
                logins.handsOut(cookies(latest), sets(next));
                latest = next;
            }
        }
        expect(idOf(cookies(first)), "nobody has shown it since").toBeUndefined();
        expect(idOf(cookies(latest))).toBe(signIn?.id);
    });

    it("does not lose the name of the website's session where it makes up one for every visitor", () => {
        const { logins, signsIn, strangers, idOf } = start();
        const [number] = strangers(5, "session");
        for (let nth = 0; nth < 500; nth++) {
            logins.handsOut([], sets(`txn_${draw(20)}=${draw(60)}`));
        }
        const signIn = signsIn("ana", [], cookies(number, `txn_${draw(20)}=${draw(60)}`));
        expect(idOf(cookies(number))).toBe(signIn?.id);
        expect([logins.isTheirs("session"), logins.isTheirs("of-another-website")]).toEqual([true, false]);
    });

    it("may be a lot in one request: what the website goes by is not hidden behind a hundred others", () => {
        const { logins, signsIn } = start();
        const session = `session=${draw()}`;
        const signIn = signsIn("ana", sets(session));
        const shown = logins.foremost(cookies(...Array.from({ length: 200 }, (_, nth) => `c${nth}=${draw()}`), session));
        expect(shown.length).toBeLessThanOrEqual(16);
        expect(logins.signInOf(shown)?.id).toBe(signIn?.id);
    });

    it("costs nobody a moment, whatever they send", () => {
        const { logins } = start();
        const longest = [`a=${"x1Y".repeat(5000)}`, ...Array.from({ length: 400 }, (_, nth) => `b${nth}=${draw(24)}`)].join("; ");
        const sent = JSON.stringify({ a: Array.from({ length: 3000 }, (_, nth) => ({ email: `${nth}@mail.example` })) });
        const started = performance.now();
        for (let time = 0; time < 20; time++) {
            logins.foremost(shows({ cookie: longest, authorization: `Bearer ${"e30.".repeat(2000)}` }));
            nameTyped("application/json", sent);
            thingsSaid("application/json", sent);
        }
        expect((performance.now() - started) / 20).toBeLessThan(25 * (process.env.CI === undefined ? 1 : 6));
    });
});
