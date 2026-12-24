// What a held visitor's request comes to: what of it is harmless, and how a website says no.

import { describe, expect, it } from "vitest";

import { harmlessPart, linksIn, newCookies, nextsAddress, placeOf, plainAgent, preferencesIn, proofCookies, refusalLike, saidByLink, saidOf, type Words, wrongSignIn, writtenOut } from "../src/held.js";
import { within } from "./helpers.js";

const NOTHING = new Set<string>();

describe("what of an address is harmless", () => {
    it("keeps a place in a list, a word that is looked for, one record, and what a mail or an advertisement puts there", () => {
        for (const search of ["?page=2", "?page=12&limit=100", "?q=blue+gloves", "?q=guantes%20de%20ni%C3%B1o", "?lang=es", "?locale=pt-BR", "?utm_source=news&utm_medium=mail", "?gclid=Cj0KCQ", "?_rsc=1ab9z"]) {
            expect(harmlessPart(search, "/list", NOTHING), search).toBe(search);
        }
    });

    it("keeps nothing that could be more than it looks like", () => {
        for (const search of [
            "?x=1", "?id=1041", "?order_id=7", "?debug=1", "?admin=true", "?role=admin", "?page=2'", "?page=-1", "?page=99999", "?limit=1000", "?id=1%27+OR+1=1", "?id=1+or+1", "?q=%3Cscript%3E", "?q=union+select+1,2", "?q=..%2Fetc", "?lang=../en", "?locale=es%00",
            "?utm_source=%3Cb%3E", "?page=2%0a", "?page", "?=2", "?page%5B%5D=2", "?__proto__=1", "?id=0x1", "?page=%", "?q=a.b", "?q=a_b;c", `?q=${"a".repeat(2000)}`,
        ]) {
            expect(harmlessPart(search, "/list", NOTHING), search).toBe("");
        }
        expect(harmlessPart("?page=2&x=1&q=gloves&y='", "/list", NOTHING)).toBe("?page=2&q=gloves");
    });

    it("keeps what the website's own links say at that address, and any number where they name one", () => {
        const page = `
            <a href="/catalog?family=nitrile&amp;sort=price">Nitrile</a> <a href='catalog?family=latex&#38;color=blue'>Latex</a> <a href="?view=grid">Grid</a>
            <a href="/product.php?id=12&ref=home">A</a> <a href="https://shop.example/offers?week=51">B</a> <a href="https://elsewhere.example/catalog?steal=1">C</a>
            <img srcset="/_next/image?url=%2Fa.png&amp;w=640&amp;q=75 640w, /_next/image?url=%2Fa.png&amp;w=750&amp;q=75 750w"> <a href="/docs/prices.pdf">Prices</a> <a href="javascript:void(0)?x=1">D</a>
            <script>self.__next_f.push([1,"{\\"href\\":\\"/hidden?a=1\\"}"])</script>`;
        const linked = linksIn(page, "/shop/list", "shop.example");
        for (const [pathname, search] of [
            ["/catalog", "?family=nitrile"], ["/catalog", "?sort=price&family=nitrile"], ["/shop/catalog", "?family=latex&color=blue"], ["/shop/list", "?view=grid"], ["/product.php", "?id=99&ref=home"], ["/offers", "?week=3"],
            ["/_next/image", "?url=%2Fa.png&w=1080&q=75"], ["/_next/image", "?url=/a.png&w=640"],
        ]) {
            expect(harmlessPart(search, pathname, linked), pathname + search).toBe(search);
        }
        for (const [pathname, search] of [["/catalog", "?family=silk"], ["/catalog", "?color=blue"], ["/catalog", "?steal=1"], ["/offers", "?week=x"], ["/_next/image", "?url=%2Fb.png"], ["/_next/image", "?url=http://169.254.169.254/"]]) {
            expect(harmlessPart(search, pathname, linked), pathname + search).toBe("");
        }
        expect(linked.has("/docs/prices.pdf")).toBe(true);
        // What an API says of where to go on counts as well.
        const list = linksIn('{"next":"/api/products?cursor=eyJpZCI6N30\\u0026limit=20","self":"https:\\/\\/shop.example\\/api\\/products?tag=new"}', "/api/products", "shop.example");
        expect(harmlessPart("?cursor=eyJpZCI6N30", "/api/products", list)).toBe("?cursor=eyJpZCI6N30");
        expect(harmlessPart("?tag=new", "/api/products", list)).toBe("?tag=new");
        // A trick is a trick, also where somebody planted it as a link.
        const planted = linksIn('<a href="/list?x=1%27+OR+%271%27%3D%271">x</a><a href="/list?file=../../../etc/passwd">y</a>', "/", "shop.example");
        expect([harmlessPart("?x=1%27+OR+%271%27%3D%271", "/list", planted), harmlessPart("?file=../../../etc/passwd", "/list", planted)]).toEqual(["", ""]);
    });

    it("reads a page's links quickly, however the page is made", () => {
        for (const piece of ['<a href="', '"/a', '"/a?b=1" ', " srcset=\"", "\\u0026", "'", '"https://', " href = '/a?"]) {
            const started = performance.now();
            linksIn(piece.repeat(Math.ceil(500_000 / piece.length)), "/", "shop.example");
            expect(performance.now() - started, piece).toBeLessThan(within(700));
        }
    });

    const place = (sent: string, linked: { has(key: string): boolean } = NOTHING) => placeOf(sent, linked, async () => "MADEUP");
    it("is a plain address, as it was sent", async () => {
        for (const sent of ["/", "/a/b-c_d.e~f", "/caf%C3%A9", "/caf%c3%a9", "/%D0%BA%D0%BE%D1%82/", "/a/", "/@somebody/posts", "/.well-known/x", "/a."]) {
            expect(await place(sent), sent).toEqual({ plain: sent, names: [] });
        }
    });

    it("is a name the website has not got, for any part that could be more than a name", async () => {
        for (const [sent, plain, ...asked] of [
            ["/a;b=1", "/MADEUP", "a;b=1"], ["/a%2fb", "/MADEUP", "a%2fb"], ["/shop/1%27/edit", "/shop/MADEUP/edit", "1%27"], ["/a/../b", "/a/MADEUP/b", ".."], ["/a/%2e%2e/b", "/a/MADEUP/b", "%2e%2e"], ["/./a", "/MADEUP/a", "."], ["//evil.example/x", "/MADEUP/evil.example/x", ""],
            ["/a%00.png", "/MADEUP.png", "a%00.png"], ["/a%", "/MADEUP", "a%25"], ["/a\\b", "/MADEUP", "a%5Cb"], ["/a b", "/MADEUP", "a%20b"], ["/<b>", "/MADEUP", "%3Cb%3E"], ["/%ff", "/MADEUP", "%ff"], ["/a+b/c'd/", "/MADEUP/MADEUP/", "a+b", "c'd"], ["/a@b", "/MADEUP", "a@b"], ["/\u{1f986}", "/MADEUP", "%F0%9F%A6%86"], ["/\ud800", "/MADEUP", "%EF%BF%BD"],
        ]) {
            expect(await place(sent), sent).toEqual({ plain, names: asked.map((one) => [`MADEUP${one.endsWith(".png") ? ".png" : ""}`, one]) });
        }
        // However many there are.
        expect((await place(`/${"'/".repeat(5000)}`)).names).toHaveLength(60);
    });

    it("may be written in another way than usual: what a website makes of that is its own affair", async () => {
        for (const [sent, plain] of [["/%70ricing", "/pricing"], ["/a//b", "/a/b"], ["/%40me", "/@me"], ["/a/%62/", "/a/b/"], ["/a%2Eb", "/a.b"]]) {
            expect(await place(sent), sent).toEqual({ plain, names: [], spelled: sent });
        }
    });

    it("is any address that the website's own pages lead to, unless it is a trick that somebody planted there", async () => {
        const linked = linksIn('<img src="/files/My photo (1).jpg"> <a href="/wiki/Gloves_(blue)">G</a> <a href="/x/1%27%20OR%20%271%27=%271">x</a> <a href="/pricing">P</a>', "/", "shop.example");
        expect([...linked]).toEqual(["/files/My%20photo%20(1).jpg", "/wiki/Gloves_(blue)", "/x/1%27%20OR%20%271%27=%271"]);
        for (const sent of ["/files/My%20photo%20(1).jpg", "/wiki/Gloves_(blue)"]) {
            expect(await place(sent, linked), sent).toEqual({ plain: sent, names: [] });
        }
        expect((await place("/x/1%27%20OR%20%271%27=%271", linked)).plain).toBe("/x/MADEUP");
        expect(saidByLink("https://elsewhere.example/a'b?x=1", "/", "shop.example")).toEqual([]);
        expect(saidByLink("/login?next=%2Faccount", "/account", "shop.example")).toEqual(["/login?next=/account"]);
        expect(saidByLink("http://[broken", "/", "shop.example")).toEqual([]);
    });

    it("is written in an answer the way servers write it", () => {
        expect(writtenOut("a b'<\"`{|}\\^%zz%41é")).toBe("a%20b'%3C%22%60%7B|%7D%5C%5E%25zz%41%C3%A9");
    });
});

describe("what else of a request goes along", () => {
    it("is a browser's name without what no name has in it", () => {
        const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 [FBAN/FBIOS;FBDV/iPhone15,2]";
        expect(plainAgent(chrome)).toBe(chrome);
        expect(plainAgent("x ${jndi:ldap://e/a} () { :;}; 'or\"1\"='1 <b> `id` \\n")).toBe("x jndi:ldap://e/a ()  :;; or1=1 b id n");
    });

    it("is how somebody likes the website, and none of its other cookies", () => {
        expect(preferencesIn("session=abc; NEXT_LOCALE=es; theme=dark; currency=MXN; a=b")).toBe("NEXT_LOCALE=es; theme=dark; currency=MXN");
        expect(preferencesIn("NEXT_LOCALE=es'; theme=<b>; lang=../x; session=1")).toBe("");
        expect(preferencesIn(null)).toBe("");
    });

    it("gives a visitor no cookie anew that it shows already", () => {
        expect(newCookies(["anon=1; Path=/", "ab=2"], "x=1; anon=9")).toEqual(["ab=2"]);
        expect(newCookies(["anon=1"], null)).toEqual(["anon=1"]);
    });
});

describe("a refusal in the website's own words", () => {
    const like = (body: string, status = 401, pathname = "/api/me"): Words => ({ status, type: "application/json", body, pathname });
    it("follows how the website writes one, for another reason and at another address", () => {
        for (const [words, status, said] of [
            [like('{"error":"Sign in first."}'), 404, '{"error":"Not found."}'],
            [like('{"error":"unauthorized"}'), 403, '{"error":"forbidden"}'],
            [like('{"error":"No autorizado"}'), 400, '{"error":"Solicitud no válida"}'],
            [like('{"error":"Debes iniciar sesión."}'), 404, '{"error":"No encontrado."}'],
            [like('{"code":"NO_SESSION","message":"não autorizado"}'), 403, '{"code":"FORBIDDEN","message":"acesso negado"}'],
            [like('{"message":"Nicht angemeldet"}'), 400, '{"message":"Ungültige Anfrage"}'],
            [like('{"message":"Accès refusé"}', 403), 401, '{"message":"Non autorisé"}'],
            [like('{"message":"Cal iniciar sessió"}'), 500, '{"message":"Sol·licitud no vàlida"}'],
            [like('{"code":"NOT_SIGNED_IN","message":"Please sign in"}'), 400, '{"code":"BAD_REQUEST","message":"Invalid request"}'],
            [like('{"error":{"code":"not-signed-in","status":401}}'), 404, '{"error":{"code":"not-found","status":404}}'],
            [like('{"statusCode":401,"message":"Unauthorized","path":"/api/me"}'), 403, '{"statusCode":403,"message":"Forbidden","path":"/api/orders"}'],
            [like('{"success":false,"errors":["x"]}'), 400, '{"success":false,"errors":[]}'],
            [like('{\n  "error": "No"\n}'), 404, '{\n  "error": "Not found"\n}'],
            [like('{"type":"AuthError","at":"2026-01-01T00:00:00.000Z"}'), 404, '{"type":"NotFound","at":"2027-01-15T08:00:00.000Z"}'],
        ] as const) {
            expect(refusalLike(words, status, "/api/orders", 1_800_000_000_000), words.body).toBe(said);
        }
    });
    it("is what the website says itself, where it turns somebody away for the same reason", () => {
        const words = like('{"error":"Please sign in to go on.","code":"NO_SESSION","path":"/api/me"}');
        expect(refusalLike(words, 401, "/api/orders", 0)).toBe('{"error":"Please sign in to go on.","code":"NO_SESSION","path":"/api/orders"}');
        // What was wrong with something else that was sent says nothing of this.
        expect(refusalLike(like('{"error":"Quantity is missing"}', 400), 400, "/api/orders", 0)).toBe('{"error":"Invalid request"}');
    });
    it("is none where there is nothing to follow", () => {
        for (const words of [null, like("no"), like("[]"), like("{}"), like('"no"'), like("null"), like(JSON.stringify(Object.fromEntries(Array.from({ length: 9 }, (_, at) => [`k${at}`, 1]))))]) {
            expect(refusalLike(words, 400, "/api/x", 0)).toBeNull();
        }
    });
    it("names the address and the method that were asked for, and never the one beside it", () => {
        expect(saidOf("Cannot GET /api/c0a1b2c3d", [["c0a1b2c3d", "users"]], "DELETE", true)).toBe("Cannot DELETE /api/users");
        expect(saidOf('{"message":"Route GET:/x not found"}', [], "POST", false)).toBe('{"message":"Route POST:/x not found"}');
        expect(saidOf('"c":["","api","c0a1b2c3d"]', [["c0a1b2c3d", "users"]], "GET", false)).toBe('"c":["","api","users"]');
        expect(saidOf("nothing at /a/c0a1b2c3d/ nor at /c111/", [["c0a1b2c3d", "b"], ["c111", "$&"]], "GET", false)).toBe("nothing at /a/b/ nor at /$&/");
        expect(saidOf("GET what you want", [], "POST", true)).toBe("GET what you want");
    });
    it("lets nothing that was sent be more than text in a page, wherever the page puts it", () => {
        const names: [string, string][] = [["c0a1b2c3d", writtenOut("';alert(1)</script><b>&amp;")]];
        const page = saidOf("<p title='/c0a1b2c3d'>/c0a1b2c3d</p><script>x('/c0a1b2c3d')</script><p>/c0a1b2c3d</p><script src=a></script><SCRIPT>c0a1b2c3d", names, "GET", true);
        const [text, script] = ["&#39;;alert(1)%3C%2Fscript%3E%3Cb%3E&amp;amp;", "%27;alert%281%29%3C%2Fscript%3E%3Cb%3E%26amp;"];
        expect(page).toBe(`<p title='/${text}'>/${text}</p><script>x('/${script}')</script><p>/${text}</p><script src=a></script><SCRIPT>${script}`);
    });
    it("is written as Next.js writes it, in a text that stands in a string of its own", () => {
        const page = '<script>self.__next_f.push([1,"0:{\\"urlParts\\":[\\"\\",\\"c0a1b2c3d\\"]}"]);x(\'c0a1b2c3d\')</script>';
        expect(saidOf(page, [["c0a1b2c3d", "1'(&)"]], "GET", true)).toBe('<script>self.__next_f.push([1,"0:{\\"urlParts\\":[\\"\\",\\"1\'(\\u0026)\\"]}"]);x(\'1%27%28%26%29\')</script>');
    });
    it("is written quickly, however the page is made", () => {
        for (const piece of ["<script ", "</script>", "c0a1b2c3d", "<script></script>"]) {
            const started = performance.now();
            saidOf(`c0a1b2c3d${piece.repeat(Math.ceil(500_000 / piece.length))}`, [["c0a1b2c3d", "x"]], "GET", true);
            expect(performance.now() - started, piece).toBeLessThan(within(500));
        }
    });
});

describe("which address a page of Next.js says it is at", () => {
    // As three versions of it write them, for /pricing: what is in the text of a script is JSON in a string of its own.
    const inScript = (json: string) => JSON.stringify(json).slice(1, -1).replace(/&/g, "\\u0026");
    const VERSIONS: Record<string, (said: string, fields: string) => string> = {
        14: (said, fields) => `"urlParts":["","pricing${said}"],"initialTree":["",{"children":["pricing",{"children":["__PAGE__${fields}",{}]}]},"$undefined"],"initialSeedData":["__PAGE__",{},[["$L2"`,
        15: (said, fields) => `"p":"","c":["","pricing${said}"],"i":false,"f":[[["",{"children":["pricing",{"children":["__PAGE__${fields}",{}]}]},"$undefined"],["__PAGE__",["$","$1"`,
        16: (said) => `"P":null,"c":["","pricing${said}"],"q":"${said}","i":false,"t":{"t":{"s":""}}`,
    };
    for (const [version, said] of Object.entries(VERSIONS)) {
        const page = (query: string, fields: Record<string, string>) => {
            const own = Object.keys(fields).length === 0 ? "" : JSON.stringify(`?${JSON.stringify(fields)}`).slice(1, -1);
            return `<h1>x</h1><script>self.__next_f.push([1,"${inScript(said(query, own))}"])</script>`;
        };
        it(`is the one that was asked for, in version ${version}`, () => {
            const asked = page("?plan=pro&next=%2Fx", { plan: "pro", next: "/x" });
            expect(nextsAddress(page("", {}), "/pricing", "", "?plan=pro&next=%2Fx")).toBe(asked);
            // What was left in of the query is there already.
            expect(nextsAddress(page("?plan=pro", { plan: "pro" }), "/pricing", "?plan=pro", "?plan=pro&next=%2Fx")).toBe(asked);
            expect(nextsAddress(page("", {}), "/pricing", "", "")).toBe(page("", {}));
            // On any other page nothing is written.
            expect(nextsAddress(page("", {}), "/offers", "", "?a=1")).toBe(page("", {}));
        });
        it(`never lets what was sent out of the text it stands in, in version ${version}`, () => {
            const wild = `</script><script>alert(1)</script>"'\\\u2028&`;
            for (const query of [`?x=${encodeURIComponent(wild)}`, `?${encodeURIComponent(wild)}=1`, new URL(`https://shop.example/?x=${wild}`).search]) {
                const shown = nextsAddress(page("", {}), "/pricing", "", query);
                expect(shown.match(/<\/?script/g)).toHaveLength(2);
                const got: unknown[] = [];
                new Function("self", /<script>(.*)<\/script>/s.exec(shown)?.[1] ?? "")({ __next_f: { push: (one: unknown) => got.push(one) } });
                expect(got).toHaveLength(1);
            }
        });
    }
    it("is written quickly, however the page is made", () => {
        for (const piece of ['"c":', '"__PAGE__",{}]', '"c":["","a"]']) {
            const text = inScript(piece).repeat(Math.ceil(400_000 / piece.length));
            const started = performance.now();
            nextsAddress(text, "/a", "", "?x=1");
            expect(performance.now() - started, piece).toBeLessThan(within(500));
        }
    });
});

describe("a sign-in that cannot be right", () => {
    const madeUp = () => "made-up";
    it("has the fields of the one that was sent, a made-up password, and nothing else that was written", () => {
        const sent = { email: "ana@shop.example", password: "hunter2", remember: true, tries: 3, next: "/x' or 1=1", profile: { a: 1 }, roles: ["admin"], "a b": "x", csrfToken: "0123456789abcdef|0123", empty: "" };
        const wrong = wrongSignIn("application/json; charset=utf-8", JSON.stringify(sent), madeUp);
        expect(JSON.parse(wrong?.body ?? "")).toEqual({ email: "ana@shop.example", password: "made-up", remember: true, tries: 3, next: "user", csrfToken: "0123456789abcdef|0123", empty: "" });
        expect([wrong?.kind, wrong?.names]).toEqual(["wrong", { email: "ana@shop.example" }]);
        for (const [type, said, body] of [
            ["application/x-www-form-urlencoded", "user=ana&pwd=x&_csrf=short&user=%27--", "user=ana&pwd=made-up&user=user"],
            // An email that is a trick is none. A password that is one is a wrong one like any other.
            ["application/json", '{"email":"a\' or 1=1--","password":"x"}', '{"email":"user","password":"made-up"}'],
            ["application/json", '{"email":{"$gt":""},"password":{"$gt":""}}', '{"password":"made-up"}'],
            ["application/json", '{"__proto__":{"admin":true},"password":"x"}', '{"password":"made-up"}'],
            // What says that a form is the website's own is no password, whatever it is called. It is plain, or it is not there.
            ["application/x-www-form-urlencoded", "_token=Zd81hTq0aPp2&form_key=ab12cd34ef&password=x", "_token=Zd81hTq0aPp2&form_key=ab12cd34ef&password=made-up"],
            ["application/x-www-form-urlencoded", "_token=..%2F..%2Fetc%2Fpasswd&csrf_token=aaaa%2F%2Fevil.example&password=x", "password=made-up"],
        ]) {
            expect(wrongSignIn(type, said, madeUp), said).toMatchObject({ body, kind: "wrong" });
        }
    });
    it("is one with nothing in it where none was sent, never a name alone, and a broken one where it cannot be read", () => {
        for (const [type, sent, body, kind] of [
            ["application/json", '{"email":"a@b.co"}', "{}", "empty"], ["application/json", "[1]", "{}", "empty"], ["application/json", "null", "{}", "empty"], ["application/json", "", "", "empty"], ["application/json", '{"email":"a@b.co', "{", "broken"], ["text/plain", '{"password":"x"}', "", "empty"], ["", "password=1", "", "empty"],
            ["application/x-www-form-urlencoded", "email=a%40b.co", "", "empty"], ["application/x-www-form-urlencoded", Array(30).fill("password=1").join("&"), "", "empty"],
        ]) {
            expect(wrongSignIn(type, sent, madeUp), sent).toEqual({ body, kind, names: {} });
        }
        expect(wrongSignIn("multipart/form-data; boundary=x", "password=1", madeUp)).toBeNull();
    });
    it("brings the proof that goes with the website's own form, and no other cookie", () => {
        expect(proofCookies("session=abc; __Host-next-auth.csrf-token=0123456789%7Cabcdef; XSRF-TOKEN=abcdefgh1234; csrf=x")).toBe("__Host-next-auth.csrf-token=0123456789%7Cabcdef; XSRF-TOKEN=abcdefgh1234");
        expect(proofCookies(null)).toBe("");
    });
});
