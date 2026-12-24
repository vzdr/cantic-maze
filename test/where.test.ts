import { describe, expect, it, vi } from "vitest";

import { decoyProxy, inFrontOf } from "../src/next.js";
import { patternOf, whereOf } from "../src/where.js";
import { ENDPOINT, fakeMaze, SITE_KEY } from "./helpers.js";

const ask = (pathname: string, headers: Record<string, string> = {}) => new Request(`https://shop.example${pathname}`, { headers: { host: "shop.example", ...headers } });
/** Which of some addresses a matcher is for. All that is expected here was compared with what Next.js itself makes of it. */
const among = (matcher: unknown, paths: string[]) => paths.filter((pathname) => whereOf({ matcher })?.(pathname, ask(pathname)));

const PATHS = ["/", "/dashboard", "/dashboard/", "/dashboard/a/b", "/dashboards", "/api/x", "/apix", "/logo.svg", "/favicon.ico", "/_next/static/a.js", "/de", "/de/shop", "/blog/12", "/blog/new"];

describe("for which addresses a website's own proxy is asked", () => {
    it("is read the way Next.js reads it", () => {
        const all: [string | string[], string[]][] = [
            ["/", ["/"]],
            ["/dashboard", ["/dashboard", "/dashboard/"]],
            ["/dashboard/:path*", ["/dashboard", "/dashboard/", "/dashboard/a/b"]],
            ["/dashboard/:path+", ["/dashboard/a/b"]],
            [["/dashboard/:path*", "/"], ["/", "/dashboard", "/dashboard/", "/dashboard/a/b"]],
            ["/:path*", PATHS],
            ["/((?!api|_next/static|_next/image|favicon.ico).*)", ["/", "/dashboard", "/dashboard/", "/dashboard/a/b", "/dashboards", "/logo.svg", "/de", "/de/shop", "/blog/12", "/blog/new"]],
            ["/((?!_next|[^?]*\\.(?:css|js(?!on)|svg|ico)).*)", ["/", "/dashboard", "/dashboard/", "/dashboard/a/b", "/dashboards", "/api/x", "/apix", "/de", "/de/shop", "/blog/12", "/blog/new"]],
            ["/(api|trpc)(.*)", ["/api/x", "/apix"]],
            ["/:locale(de|en)/:path*", ["/de", "/de/shop"]],
            ["/blog/:id(\\d{1,})", ["/blog/12"]],
        ];
        for (const [matcher, should] of all) {
            expect(among(matcher, PATHS), String(matcher)).toEqual(should);
        }
        expect(whereOf(undefined)).toBeUndefined();
        expect(whereOf({ runtime: "nodejs" }), "for every one").toBeUndefined();
    });

    it("is also where Next.js hands out what is in such a page, and not where a file only ends like that", () => {
        const PARTS = ["/dashboard.json", "/dashboard.rsc", "/dashboard.segments/_tree.segment.rsc", "/dashboard.segments/_tree.segment", "/dashboard.html", "/manifest.json", "/index", "/index.json", "/index.rsc", "/index.segments/_tree.segment"];
        const all: [matcher: unknown, should: string[]][] = [
            ["/dashboard", PARTS.slice(0, 4)],
            ["/dashboard/:path*", PARTS.slice(0, 4)],
            ["/", PARTS.slice(6)],
            // "No files": what has a dot in it is none of its business, with an ending or without.
            ["/((?!.*\\..*).*)", ["/index"]],
            ["/((?!api|manifest).*)", PARTS.filter((path) => path !== "/manifest.json")],
        ];
        for (const [matcher, should] of all) {
            expect(among(matcher, PARTS), String(matcher)).toEqual(should);
        }
    });

    it("is asked about what one page fetches of another as about the page, whatever a request says that it is", () => {
        expect(among(["/dashboard/:path*", "/"], ["/_next/data/x/dashboard.json", "/_next/data/x/dashboard/a.json", "/_next/data/x/index.json", "/_next/data/x/pricing.json", "/_next/data/dashboard"])).toEqual(["/_next/data/x/dashboard.json", "/_next/data/x/dashboard/a.json", "/_next/data/x/index.json"]);
        // A page that is fetched has a file's name, and a proxy that leaves files alone is not asked about it. But whether this is
        // one that is fetched anybody can write: the door that somebody guards is guarded all the same.
        expect(whereOf({ matcher: "/((?!.*\\..*|_next).*)" })?.("/dashboard", ask("/dashboard", { "x-nextjs-data": "1" }))).toBe(true);
    });

    it("is asked about an address however it is written", () => {
        expect(among("/dashboard/:path*", ["/%64ashboard", "/dashboard%2Fa", "/%64ashboard/a", "/%", "/dashboard/%E0%A4%A", "/pricing"])).toEqual(["/%64ashboard", "/dashboard%2Fa", "/%64ashboard/a", "/dashboard/%E0%A4%A"]);
    });

    it("goes by what a request has to have, and by what it must not", () => {
        const is = (matcher: unknown, request: Request) => whereOf({ matcher })?.(new URL(request.url).pathname, request);
        const signedIn = { source: "/x", has: [{ type: "cookie", key: "session", value: "a.*" }] };
        expect([is(signedIn, ask("/x", { cookie: "b=1; session=abc" })), is(signedIn, ask("/x", { cookie: "session=xyz" })), is(signedIn, ask("/x")), is(signedIn, ask("/y", { cookie: "session=abc" }))]).toEqual([true, false, false, false]);
        const noPrefetch = { source: "/x", missing: [{ type: "header", key: "next-router-prefetch" }, { type: "header", key: "purpose", value: "prefetch" }] };
        expect([is(noPrefetch, ask("/x")), is(noPrefetch, ask("/x", { "next-router-prefetch": "1" })), is(noPrefetch, ask("/x", { purpose: "other" })), is(noPrefetch, ask("/x", { purpose: "prefetch" }))]).toEqual([true, false, true, false]);
        const query = { source: "/x", has: [{ type: "query", key: "q", value: "(a|b)" }] };
        expect([is(query, ask("/x?q=a")), is(query, ask("/x?q=c&q=a")), is(query, ask("/x?q=c")), is(query, ask("/x"))]).toEqual([true, true, false, false]);
        const byName = { source: "/x", has: [{ type: "host", value: "shop\\.example" }] };
        expect([is(byName, ask("/x")), is(byName, ask("/x", { host: "other.example:3000" }))]).toEqual([true, false]);
    });

    it("is the address as Next.js says it, without the website's folder and the language", () => {
        const inFolder = Object.assign(ask("/shop/de/dashboard"), { nextUrl: { pathname: "/dashboard" } });
        expect(whereOf({ matcher: "/dashboard" })?.("/shop/de/dashboard", inFolder)).toBe(true);
    });

    it("is never guessed at", () => {
        for (const matcher of ["dashboard", "/a{-:b}?", "/a(b", [{ source: "/x", locale: false }], [{}], [null]]) {
            expect(() => whereOf({ matcher }), JSON.stringify(matcher)).toThrow();
        }
        expect(patternOf("/a.b/c+d").test("/aXb/c+d")).toBe(false);
    });
});

describe("the plugin in front of a website's own proxy, which stays in its file", () => {
    const options = { siteKey: SITE_KEY, endpoint: ENDPOINT, fetch: fakeMaze().fetch, warn: () => undefined };
    const guard = (request: Request) => (request.headers.has("cookie") ? undefined : Response.redirect("https://shop.example/login", 307));

    it("has it asked for the same addresses as before, whichever way the file gives it", async () => {
        for (const site of [{ middleware: guard }, { proxy: guard }, { default: guard }, { middleware: guard, default: () => new Response("not this one") }]) {
            const run = inFrontOf({ ...site, config: { matcher: ["/dashboard/:path*"] } }, options);
            const said = async (pathname: string, headers = {}) => ((await run(ask(pathname, headers))) as Response | undefined)?.status;
            expect([await said("/dashboard/orders"), await said("/dashboard/orders", { cookie: "session=1" }), await said("/pricing"), await said("/dashboards")]).toEqual([307, undefined, undefined, undefined]);
        }
        // One that says nothing of where is asked everywhere.
        expect(((await inFrontOf({ default: guard }, options)(ask("/pricing"))) as Response).status).toBe(307);
    });

    it("has its answers go out as it gave them, with all that Next.js reads in them", async () => {
        const goesOn = new Response(null, { headers: { "x-middleware-next": "1", "x-middleware-request-x-user": "ana", "set-cookie": "lang=de" } });
        const run = inFrontOf({ default: () => goesOn }, options);
        expect(await run(ask("/"))).toBe(goesOn);
        const seen: unknown[][] = [];
        const event = { waitUntil: () => undefined };
        await inFrontOf({ default: (...all: unknown[]) => void seen.push(all) }, options)(ask("/"), event, "more");
        expect(seen[0].slice(1)).toEqual([event, "more"]);
    });

    it("does not let the website start where the file has none any more, or says where in a way nobody here knows", () => {
        expect(() => inFrontOf({ config: { matcher: "/x" } }, options)).toThrow("no proxy or middleware in it");
        expect(() => inFrontOf({ default: guard, config: { matcher: "/a{b}?" } }, options)).toThrow("not written in a way");
        expect(decoyProxy(options)).toBeTypeOf("function");
    });

    it("says so where the file runs for others by now than the one in front of it names: who asks for a live connection there would go by both", () => {
        const LEFT_OUT = { source: "/", missing: [{ type: "header", key: "upgrade" }] };
        const WITH = { source: "/orders", has: [{ type: "cookie", key: "lang" }] };
        const said = (matcher: unknown, asked?: unknown[]) => {
            const warn = vi.fn();
            inFrontOf({ default: guard, ...(matcher === undefined ? {} : { config: { matcher } }) }, { ...options, warn }, asked === undefined ? undefined : { matcher: asked });
            return warn.mock.calls.map(([line]) => String(line));
        };
        expect([said("/dashboard/:path*", [LEFT_OUT, "/dashboard/:path*"]), said(["/a", WITH], [LEFT_OUT, WITH, "/a", "/b"]), said("/dashboard/:path*")]).toEqual([[], [], []]);
        expect(said(["/dashboard/:path*", "/admin/:path*"], [LEFT_OUT, "/dashboard/:path*"])).toEqual([expect.stringContaining('your own middleware runs for "/admin/:path*" by now')]);
        // Named with something left out is not named.
        expect(said("/", [LEFT_OUT])).toHaveLength(1);
        expect(said(undefined, [LEFT_OUT, "/dashboard/:path*"])).toEqual([expect.stringContaining('runs for "/:path*" by now')]);
    });
});
