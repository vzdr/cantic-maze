// Whether a password was wrong most websites do not say with a number. They show the page again that it was typed on, or send whoever typed it back there. Guessing has to be seen there as
// well, and nobody who signs in may be taken for one who guesses: not a school class, not a company behind one front end, and not somebody whose app has an old password.

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import { isSignIn } from "../src/hunt.js";
import { typesAPassword } from "../src/logins.js";
import { mazeNode } from "../src/node.js";
import { leadsBack, saysItWasWrong } from "../src/signed.js";
import { settled } from "./helpers.js";

const FORM = '<form method="post"><input name="email"><input name="password" type="password"></form>';

describe("an address that somebody signs in at", () => {
    it.each(["/login", "/users/sign_in", "/users/log_in", "/users/log-in", "/admin/login/", "/accounts/login/", "/login_check", "/Identity/Account/Login", "/Account/LogOn", "/login.php", "/user/login.php", "/signin.php", "/customer/account/loginPost/", "/login.jsp", "/login.do", "/Login.aspx", "/login.xhtml", "/wp-login.php", "/do_login", "/checklogin.php", "/api/auth/sign-in/email", "/api/auth/callback/credentials", "/api/auth/local", "/api-token-auth/", "/iniciar-sesion", "/connexion", "/index.php/login"])(
        "is one: %s",
        (address) => expect(isSignIn(address)).toBe(true),
    );
    it.each(["/", "/users", "/logins", "/login-help", "/blog/how-to-sign-in", "/signing-ceremony", "/products/login-pad", "/logout", "/users/sign_out", "/authenticate-artwork", "/connexions-suisse", "/session", "/userlogins.csv", "/kurse/anmelden"])("is none: %s", (address) => expect(isSignIn(address)).toBe(false));
});

describe("whether somebody typed a password", () => {
    it.each<[string, string, boolean]>([
        ["application/x-www-form-urlencoded", "email=ana%40mail.net&password=x", true],
        ["application/x-www-form-urlencoded", "user%5Bemail%5D=a&user%5Bpassword%5D=x", true],
        ["application/x-www-form-urlencoded", "log=ana&pwd=x", true],
        ["application/json", '{"email":"ana@mail.net","password":"x"}', true],
        ["application/json", '{"user":{"login":"ana","contraseña":"x"}}', true],
        ["multipart/form-data; boundary=b", '--b\r\nContent-Disposition: form-data; name="1_password"\r\n\r\nx\r\n--b--', true],
        // The first of two steps asks for no more than a name.
        ["application/x-www-form-urlencoded", "email=ana%40mail.net", false],
        ["application/x-www-form-urlencoded", "email=ana%40mail.net&password=", false],
        ["application/x-www-form-urlencoded", "code=123456", false],
        ["", "", false],
    ])("%s %s: %s", (type, sent, is) => expect(typesAPassword(type, sent)).toBe(is));
});

describe("what a sign-in is answered with", () => {
    it.each<[string, string, boolean]>([
        ["/login", "/login", true],
        ["/login", "https://shop.example.com/login", true],
        ["/login/", "/login", true],
        ["/login", "/login?error", true],
        ["/login", "/login?error=1&continue=/account", true],
        ["/login", "?failed=1", true],
        ["/shop/login", "login", true],
        ["/users/sign_in", "/users/sign_in", true],
        ["/session", "/session", true],
        ["/session", "https://shop.example.com/session/new", true],
        ["/session", "/session/newest", false],
        ["/session", "/login?reason=wrong", true],
        ["/login", "/", false],
        ["/login", "/account", false],
        ["/login", "https://shop.example.com", false],
        ["/login", "", false],
        ["/login", "/login/success", false],
        ["/login", "/login?welcome=1", false],
        // Something more is asked for: the password was right.
        ["/login", "/login/2fa", false],
        ["/login", "/login?step=2", false],
        ["/users/sign_in", "/users/sign_in/otp", false],
        ["/login", "/two-factor-challenge", false],
        ["/session", "/sessions/verify", false],
    ])("%s that leads to %s is the way back: %s", (pathname, to, is) => expect(leadsBack(pathname, to)).toBe(is));

    it.each<[string, string, boolean]>([
        ["text/html; charset=utf-8", `<p>Wrong.</p>${FORM}`, true],
        ["text/html", "<INPUT NAME=p TYPE = 'password' >", true],
        ["text/html", '<input class="a" name="p"\n  type=password>', true],
        ["text/html", "<h1>Hello Ana</h1><input type=text name=q><p>type=password</p>", false],
        ["text/html", '<label>Code</label><input type="text" name="otp">', false],
        ["application/json", '{"success":false}', true],
        // The password was right, and something more is asked for. Where that was wrong it says so.
        ["application/json", '{"success":false,"requires2FA":true}', false],
        ["application/json", '{"success":false,"message":"mfa_required"}', false],
        ["application/json", '{"error":"2FA_REQUIRED","message":"Enter the one-time code"}', false],
        ["application/json", '{"ok":false,"two_factor":"sms"}', false],
        ["application/json", '{"success":false,"message":"Invalid OTP code"}', true],
        ["application/json", '{"success":false,"twoFactorEnabled":false}', true],
        ["application/json", '{"ok":false,"message":"Wrong password"}', true],
        ["application/json", '{"status":"error"}', true],
        ["application/json", '{"error":"Invalid credentials"}', true],
        ["application/json", '{"errors":["Wrong password"]}', true],
        ["application/json", '{"url":"https://shop.example.com/login?error=CredentialsSignin"}', true],
        ["application/json", "false", true],
        ["application/json", '{"success":true,"token":"x"}', false],
        ["application/json", '{"status":"ok","error":null,"errors":[]}', false],
        ["application/json", '{"user":{"error":"none"}}', false],
        ["application/json", '{"status":200}', false],
        ["application/json", '{"url":"https://shop.example.com/account"}', false],
        ["application/json", "[]", false],
        ["text/plain", "error", false],
        ["", "", false],
    ])("%s %s says that it was wrong: %s", (type, text, is) => expect(saysItWasWrong(type, text)).toBe(is));

    it("costs no time to speak of, however a page is made to be hard to read", () => {
        const at = performance.now();
        for (const page of ["<input ".repeat(60_000), `<input ${"type ".repeat(80_000)}`, `<input ${" ".repeat(400_000)}`, "<input type=\n".repeat(30_000)]) {
            saysItWasWrong("text/html", page);
        }
        expect(performance.now() - at).toBeLessThan(400);
    });
});

/** How the usual frameworks answer a sign-in, a right one and a wrong one. */
type Answer = [status: number, headers: Record<string, string>, body: string];
const page = (body: string): Answer => [200, { "content-type": "text/html" }, body];
const to = (location: string, status = 302): Answer => [status, { location }, ""];
const SITES: Record<string, { address: string; right: Answer; wrong: Answer }> = {
    "an API that says it with a number": { address: "/api/login", right: [200, { "content-type": "application/json" }, '{"token":"x"}'], wrong: [401, { "content-type": "application/json" }, '{"error":"no"}'] },
    "an API that says it with words": { address: "/api/login", right: [200, { "content-type": "application/json" }, '{"success":true}'], wrong: [200, { "content-type": "application/json" }, '{"success":false}'] },
    "Rails with Devise": { address: "/users/sign_in", right: to("/", 303), wrong: [422, { "content-type": "text/html" }, FORM] },
    "Rails 8": { address: "/session", right: to("/"), wrong: to("/session/new") },
    Django: { address: "/accounts/login/", right: to("/accounts/profile/"), wrong: page(FORM) },
    Laravel: { address: "/login", right: to("http://shop.example.com/home"), wrong: to("http://shop.example.com/login") },
    Spring: { address: "/login", right: to("/"), wrong: to("/login?error") },
    "ASP.NET": { address: "/Identity/Account/Login", right: to("/"), wrong: page(FORM) },
    "PHP by hand": { address: "/login.php", right: page("<h1>Hello Ana</h1>"), wrong: page(`<p>Wrong</p>${FORM}`) },
    "a website with a second factor": { address: "/login", right: to("/login/2fa"), wrong: to("/login") },
};
const PYTHON = { "user-agent": "python-requests/2.32" };
const FRONT_END = { "user-agent": "axios/1.7.9" };
const CHROME = { "user-agent": "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "sec-fetch-site": "same-origin", "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-user": "?1", "accept-language": "en", accept: "text/html" };

describe.each(Object.entries(SITES))("%s", (_name, { address, right, wrong }) => {
    let server: Server | undefined;
    afterEach(() => void server?.close());

    /** A website whose passwords all begin with "right", and what its form sends. Gives how often a password got as far as the website, and whom the plugin locked out. */
    async function open(form = (who: string, password: string) => `email=${who}&password=${password}`) {
        const log: string[] = [];
        /** How many sign-ins the website saw, and how many of them somebody guessed. The plugin asks once itself how the website says no. */
        const reached = { count: 0, guesses: 0 };
        /** The sessions of the website that somebody got. */
        const given: string[] = [];
        const plugin = mazeNode({ site: "cs_alone", trustProxy: 1, warn: (line: string) => void log.push(line) });
        server = createServer((req, res) => {
            void plugin(req, res, () => {
                let sent = "";
                req.on("data", (piece) => (sent += String(piece)));
                req.on("end", () => {
                    if (req.url?.startsWith("/api/my-") === true) {
                        res.writeHead(401).end();
                        return;
                    }
                    if (req.method !== "POST") {
                        res.writeHead(200, { "content-type": "text/html" }).end((req.headers.cookie ?? "").includes("sid=") ? "<h1>Hello</h1>" : FORM);
                        return;
                    }
                    reached.count++;
                    reached.guesses += sent.includes("password=guess-") ? 1 : 0;
                    const [status, headers, body] = sent.includes("password=right") ? right : wrong;
                    res.writeHead(status, sent.includes("password=right") ? { ...headers, "set-cookie": `sid=${reached.count}; HttpOnly` } : headers).end(body);
                });
            });
        });
        await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
        const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        const signIn = async (who: string, password: string, headers: Record<string, string>, more = "") => {
            const answer = await fetch(at + address, { method: "POST", redirect: "manual", headers: { "x-forwarded-for": "203.0.113.9", "content-type": "application/x-www-form-urlencoded", ...headers }, body: form(who, password) + more });
            await answer.text();
            await settled();
            given.push(...answer.headers.getSetCookie().filter((cookie) => /^sid=\d+;/.test(cookie)));
            return answer.status;
        };
        const looks = async (path: string, headers: Record<string, string>) => (await fetch(at + path, { headers: { "x-forwarded-for": "203.0.113.9", ...headers } })).text();
        return { signIn, looks, log, reached, given };
    }

    it("locks out a script after ten wrong passwords, and what looks like a browser after twenty-five", async () => {
        for (const [headers, most] of [[PYTHON, 10], [CHROME, 25]] as [Record<string, string>, number][]) {
            const { signIn, log, reached } = await open();
            for (let guess = 0; guess < 40; guess++) {
                await signIn("ana", `guess-${guess}`, headers);
            }
            expect(reached.guesses).toBe(most);
            expect(log).toEqual([expect.stringContaining("because it tried one wrong password after another")]);
            server?.close();
        }
    });

    it("leaves a front end alone that signs in a whole company, and one in four of them mistypes their password first", async () => {
        const { signIn, log } = await open();
        for (let person = 0; person < 40; person++) {
            if (person % 4 === 0) {
                await signIn(`person-${person}`, `mistyped-${person}`, FRONT_END);
            }
            await signIn(`person-${person}`, `right-${person}`, FRONT_END);
        }
        expect(log).toEqual([]);
    });

    it("leaves a school class alone, with the very same browser at one address, who all sign in at nine o'clock", async () => {
        const { signIn, looks, log } = await open();
        for (let pupil = 0; pupil < 34; pupil++) {
            await looks(address, CHROME);
            if (pupil % 2 === 0) {
                await signIn(`pupil-${pupil}`, `mistyped-${pupil}`, CHROME);
            }
            await signIn(`pupil-${pupil}`, `right-${pupil}`, CHROME);
            await looks(`/lessons/${"abcdefgh"[pupil % 8]}`, { ...CHROME, cookie: `sid=${pupil}` });
        }
        expect(log).toEqual([]);
    });

    it("lets a whole office back in by the first right password, where the website knew nobody for a while and told each of them that theirs is wrong", async () => {
        const { signIn, log, given } = await open();
        for (let person = 0; person < 27; person++) {
            await signIn(`person-${person}`, `mistyped-${person}`, CHROME);
        }
        expect(log).toEqual([expect.stringContaining("because it tried a wrong password for one name after another. If those were your own people, the first right password lets all of them back in")]);
        for (let person = 0; person < 27; person++) {
            await signIn(`person-${person}`, `right-${person}`, CHROME);
        }
        expect(given, "every one of them").toHaveLength(27);
        expect(log.slice(1)).toEqual([expect.stringContaining("back in")]);
    });

    it.each(["dni=WHO", "expediente=WHO&centro=12", "customer%5Bcard_no%5D=WHO", "brugernavn=WHO&lang=da"])("does so whatever the field is called in which they say who they are: %s", async (field) => {
        const form = (who: string, password: string) => `${field.replace("WHO", who)}&password=${password}`;
        const { signIn, log, given } = await open(form);
        for (let person = 0; person < 27; person++) {
            await signIn(`person-${person}`, `mistyped-${person}`, CHROME);
        }
        for (let person = 0; person < 27; person++) {
            await signIn(`person-${person}`, `right-${person}`, CHROME);
        }
        expect([given.length, log[0]]).toEqual([27, expect.stringContaining("because it tried a wrong password for one name after another")]);
        server?.close();
        const guessed = await open(form);
        for (let guess = 0; guess < 30; guess++) {
            await guessed.signIn("ana", `guess-${guess}`, CHROME);
        }
        await guessed.signIn("ana", "right", CHROME);
        expect([guessed.given, guessed.log], "one name is one name by any word").toEqual([[], [expect.stringContaining("because it tried one wrong password after another")]]);
    });

    it("lets it back in a minute and a half after its passwords are right again at the latest, also where more of them tried in vain meanwhile", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        try {
            const { signIn, given } = await open();
            for (let person = 0; person < 40; person++) {
                await signIn(`person-${person}`, `mistyped-${person}`, CHROME);
            }
            await signIn("person-0", "right-0", CHROME);
            expect(given, "the tries that they have for now are used up").toEqual([]);
            vi.setSystemTime(Date.now() + 90_000);
            for (let person = 0; person < 40; person++) {
                await signIn(`person-${person}`, `right-${person}`, CHROME);
            }
            expect(given, "every one of them").toHaveLength(40);
        } finally {
            vi.useRealTimers();
        }
    });

    it("stops whoever tries one password for each name that there is all the same, in a browser after twenty-five, and then three get through in a minute and a half", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        try {
            for (const [headers, most, more, why] of [[PYTHON, 10, 0, "one wrong password after another"], [CHROME, 28, 3, "a wrong password for one name after another"]] as [Record<string, string>, number, number, string][]) {
                const { signIn, log, reached } = await open();
                const tries = async (from: number, names: number) => {
                    const before = reached.guesses;
                    for (let name = from; name < from + names; name++) {
                        await signIn(`name-${name}`, "guess-summer", headers);
                    }
                    return reached.guesses - before;
                };
                expect(await tries(0, 60)).toBe(most);
                expect(log).toEqual([expect.stringContaining(`because it tried ${why}`)]);
                vi.setSystemTime(Date.now() + 80_000);
                expect(await tries(60, 5)).toBe(0);
                vi.setSystemTime(Date.now() + 10_000);
                expect(await tries(65, 10)).toBe(more);
                server?.close();
            }
        } finally {
            vi.useRealTimers();
        }
    });

    it("takes eight names for nobody's office, with four passwords for each", async () => {
        const { signIn, log, reached, given } = await open();
        for (let guess = 0; guess < 32; guess++) {
            await signIn(`name-${guess % 8}`, `guess-${guess}`, CHROME);
        }
        await signIn("name-1", "right", CHROME);
        expect([reached.guesses, given]).toEqual([25, []]);
        expect(log).toEqual([expect.stringContaining("because it tried one wrong password after another")]);
    });

    it("lets nobody go by a wrong password who is held for being turned away, and does by a right one", async () => {
        for (const [password, isLetGo] of [["mistyped", false], ["right", true]] as [string, boolean][]) {
            const { signIn, looks, log } = await open();
            // An app that was opened before anybody had signed in asks for all that it shows.
            for (const shut of ["orders", "cart", "messages", "points", "devices", "invoices"]) {
                await looks(`/api/my-${shut}`, FRONT_END);
            }
            await settled();
            expect(log).toHaveLength(1);
            await signIn("ana", password, FRONT_END);
            expect(log.some((line) => line.includes("let 203.0.113.9 (axios/1.7.9) back in")), password).toBe(isLetGo);
            server?.close();
        }
    });

    it.skipIf(wrong[0] >= 400)("takes nobody for one who guesses who has only said their name so far, and is asked for the password next", async () => {
        const { signIn, log } = await open();
        for (let person = 0; person < 40; person++) {
            await signIn(`person-${person}`, "", FRONT_END);
        }
        expect(log).toEqual([]);
    });

    it("locks them out also where they open other pages first or in between, and where they sign in with a name of their own now and then", async () => {
        for (const [headers, most] of [[PYTHON, 10], [CHROME, 25]] as [Record<string, string>, number][]) {
            for (const [first, between, isTheirOwn] of [[["/", "/about", "/products", "/help"], [], false], [[], ["/", "/about"], false], [["/", "/about"], ["/products"], true]] as [string[], string[], boolean][]) {
                const { signIn, looks, log, reached } = await open();
                for (const page of first) {
                    await looks(page, headers);
                }
                for (let guess = 0; guess < 40; guess++) {
                    for (const page of between) {
                        await looks(page, headers);
                    }
                    if (isTheirOwn && guess % 4 === 0) {
                        await signIn("mallory", "right", headers);
                    }
                    await signIn("ana", `guess-${guess}`, headers);
                }
                // It is counted once an answer is out. On a machine that is very busy the next guess may be there before that.
                expect(reached.guesses, `${headers["user-agent"]} ${first.length} ${between.length}`).toBeGreaterThanOrEqual(most);
                expect(reached.guesses).toBeLessThanOrEqual(most + 8);
                expect(log).toEqual([expect.stringContaining("because it tried one wrong password after another")]);
                server?.close();
            }
        }
    });

    it("gives nothing for the right password either, once it has locked out whoever guesses", async () => {
        for (const [wrongOnes, sessions] of [[9, 1], [10, 0], [12, 0]] as [number, number][]) {
            const { signIn, given } = await open();
            for (let guess = 0; guess < wrongOnes; guess++) {
                await signIn("ana", `guess-${guess}`, PYTHON);
            }
            await signIn("ana", "right", PYTHON);
            expect(given, `after ${wrongOnes}`).toHaveLength(sessions);
            server?.close();
        }
    });

    it("counts an old password that an app goes on trying once, whatever else is new in its form each time", async () => {
        const { signIn, log } = await open();
        for (let time = 0; time < 40; time++) {
            const drawn = Math.random().toString(36).slice(2);
            await signIn("ana", "of-last-year", PYTHON, `&authenticity_token=${drawn}&_token=${drawn}&csrfmiddlewaretoken=${drawn}&__RequestVerificationToken=${drawn}&_csrf=${drawn}`);
        }
        expect(log).toEqual([]);
    });
});
