// Which pages of the maze's can do nothing by themselves: only those go out without a header that says so.

import { describe, expect, it } from "vitest";

import { isInertPage } from "../src/inert.js";
import { within } from "./helpers.js";

const HTML = "text/html; charset=utf-8";
const isMazes = (address: string) => address.startsWith("/api/ops-0a1b2c3d/");
const SIGN_IN = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Sign in</title>
<link rel="stylesheet" href="/assets/panel.css">
<style>body { font: 15px/1.5 sans-serif } .auth { max-width: 320px; margin: 10% auto }</style>
</head>
<body>
<!-- build 5512 -->
<div class="auth">
<h1>Sign in</h1>
<form method="post" action="/api/ops-0a1b2c3d/token?next=%2F&amp;from=panel">
<label>Username <input type="text" name="email" autocomplete="username" required></label>
<label>Password <input type="password" name="password" autocomplete="current-password" required></label>
<input type="hidden" name="form_token" value="2b5a328660c0">
<button type="submit" aria-label="Continue">Continue</button>
</form>
<p><a href="/help" rel="help">Forgot your password?</a> 1 &lt; 2 &amp; 3. No action or href="x" needed.</p>
</div>
</body>
</html>`;
const REFUSED = '<?xml version="1.0" encoding="UTF-8"?>\n<Error><Code>AccessDenied</Code><Message>Access Denied.</Message><Resource>/</Resource><RequestId>18F39C0961A3F2D8</RequestId></Error>';

describe("a page that can only be looked at", () => {
    it("is one that is made of nothing else", () => {
        expect(isInertPage(HTML, SIGN_IN, isMazes)).toBe(true);
        expect(isInertPage("text/html;charset=UTF-8", "<h1>Not found</h1>", isMazes)).toBe(true);
        for (const type of ["application/xml", "text/xml; charset=utf-8"]) {
            expect(isInertPage(type, REFUSED, isMazes), type).toBe(true);
        }
        const list = '<?xml version="1.0"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>x</Name></ListBucketResult>';
        expect(isInertPage("application/xml", list, isMazes)).toBe(true);
    });

    it.each([
        ["script", "<script>alert(1)</script>"], ["script in capitals", "<SCRIPT SRC=/x.js></SCRIPT>"], ["half a script", "<scr<b>ipt>alert(1)</script>"], ["something to do on an event", '<div class="x" onclick="alert(1)">x</div>'], ["the same with no space", '<div/onclick="alert(1)">'],
        ["an event in an attribute without quotes", "<input autofocus onfocus=alert(1)>"], ["an attribute that ends early", '<p title="a"onmouseover="alert(1)">x</p>'], ["a picture", '<img src="x" onerror="alert(1)">'], ["a drawing", "<svg><p>x</p></svg>"], ["a formula", "<math></math>"],
        ["a frame", '<iframe src="/account"></iframe>'], ["an object", '<object data="/x"></object>'], ["another base", '<base href="https://evil.example/">'], ["being sent on", '<meta http-equiv="refresh" content="0;url=https://evil.example/">'],
        ["a link that runs", '<a href="javascript:alert(1)">x</a>'], ["one that hides it", '<a href="java&#115;cript:alert(1)">x</a>'], ["a link elsewhere", '<a href="https://evil.example/">x</a>'], ["one that looks like here", '<a href="//evil.example/">x</a>'], ["one with the other slash", '<a href="/\\evil.example">x</a>'], ["a link with a line in it", '<a href="/\nx">x</a>'], ["a link to nowhere", "<a href>x</a>"],
        ["a form to the website's own", '<form method="post" action="/api/orders"><button>Go</button></form>'], ["a form elsewhere", '<form action="https://evil.example/x"></form>'], ["a form that climbs out", '<form action="//x/api/ops-0a1b2c3d/"></form>'], ["a button that leads elsewhere", '<button formaction="/api/orders">x</button>'],
        ["a style that loads", "<style>body { background: url(https://evil.example/x) }</style>"], ["one that hides it", "<style>body { background: \\75rl(x) }</style>"], ["one that brings another", '<style>@import "/x.css";</style>'], ["a style that ends early", "<style>a{}</style><script>x</script>"], ["a style of one element", '<p style="position:fixed">x</p>'],
        ["a note that never ends", "<!-- x <p>y</p>"], ["a note for old browsers", "<!--[if IE]><script>x</script><![endif]-->"], ["a letter that opens something", "1 < 2"], ["another kind of page", "<!DOCTYPE svg>"], ["an instruction", "<?php echo 1 ?>"], ["a nameless element", "<>"], ["a new kind of element", "<my-panel></my-panel>"], ["a template", "<template><p>x</p></template>"], ["a link to something that runs", '<link rel="modulepreload" href="/x.js">'],
    ])("is not one with %s in it", (_what, piece) => {
        expect(isInertPage(HTML, SIGN_IN.replace("<h1>Sign in</h1>", () => piece), isMazes)).toBe(false);
    });

    it("is never one that does not say what it is, or in which letters", () => {
        for (const type of ["", "text/html", "text/html; charset=utf-7", "image/svg+xml", "application/xhtml+xml", "text/html; charset=utf-8, text/html", "application/xml; charset=utf-16", "multipart/x-mixed-replace"]) {
            expect(isInertPage(type, "<p>x</p>", isMazes), type).toBe(false);
        }
    });

    it("is no record that a browser makes more of than text", () => {
        for (const text of ['<x xmlns="http://www.w3.org/1999/xhtml"><script>x</script></x>', '<?xml version="1.0"?><?xml-stylesheet href="/x.xsl"?><x/>', '<!DOCTYPE x [<!ENTITY a "b">]><x/>', '<x xmlns="http://www.w3.o&#114;g/2000/svg"/>']) {
            expect(isInertPage("application/xml", text, isMazes), text).toBe(false);
        }
    });

    it("is a record that writes a quotation mark by its number, and nothing else", () => {
        expect(isInertPage("application/xml", "<Contents><ETag>&#34;0a1b&#34;</ETag><Key>men&#39;s.pdf</Key></Contents>", isMazes)).toBe(true);
        for (const text of ["<a>&#60;script&#62;</a>", "<a>&#x22;</a>", "<a>&#3;4;</a>", "<a>&#340;</a>"]) {
            expect(isInertPage("application/xml", text, isMazes), text).toBe(false);
        }
    });

    it("is told quickly, however it is made", () => {
        for (const piece of ["<", "<p ", '<p class="', "<!--", "<a href=", "<style>", "<p id id id ", 'x="', "&", '<p class="a" ']) {
            const text = piece.repeat(Math.ceil(300_000 / piece.length));
            const started = performance.now();
            isInertPage(HTML, text, isMazes);
            isInertPage("application/xml", text, isMazes);
            expect(performance.now() - started, piece).toBeLessThan(within(1000));
        }
    });
});
