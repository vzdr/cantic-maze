// The file for any PHP website, on the web servers websites really run on: Apache with PHP in it, and
// nginx with PHP beside it. What goes over the wire is read byte by byte: a browser would hide what a
// server says too much.
//
//   DOCKER="docker" node php/test/servers.mjs [image ...]
import * as http from "node:http";

import { complaintsOf, docker, gone, NAMES, pause, PORTS, startWebsite, visit } from "./containers.mjs";

// They have Apache or PHP-FPM in them already. Of WordPress nothing is started.
// Many a host has PHP keep the first few thousand letters before they go out ("+kept"), or compress all of it ("+zlib"). And many a
// web server says that it speaks https, where something in front of it does ("+https").
const IMAGES = process.argv.length > 2 ? process.argv.slice(2) : ["wordpress:php8.3-apache", "wordpress:5.8-php7.4-apache", "wordpress:php8.4-fpm", "wordpress:php8.3-apache+kept", "wordpress:php8.4-fpm+kept", "wordpress:php8.3-apache+zlib", "wordpress:php8.4-fpm+zlib", "wordpress:php8.3-apache+https", "wordpress:php8.4-fpm+https"];
const failures = [];

// A maze service that takes every question and never answers.
const silent = http.createServer(() => undefined).listen(PORTS + 3, "0.0.0.0");

async function play(name, port) {
    const [image, kind = ""] = name.split("+");
    const zlib = kind === "zlib";
    const fpm = image.includes("fpm");
    const php = `${NAMES}-srv-${port}`;
    const check = (what, right, shown = "") => {
        console.log(`  ${right ? "ok  " : "FAIL"}  ${name}: ${what}${right || shown === "" ? "" : `   [${String(shown).replace(/\s+/g, " ").slice(0, 300)}]`}`);
        if (!right) failures.push(`${name}: ${what}`);
    };
    // Several workers, so that somebody who waits is seen to wait.
    const names = startWebsite({
        name: php, port, image, file: "test/stories/website.php", settings: { CANTIC_SITE_KEY: "cd_nobody", CANTIC_ENDPOINT: `http://host.docker.internal:${PORTS + 3}`, CANTIC_HUNT: "on" },
        ini: { "zlib.output_compression": zlib ? "1" : "0", output_buffering: kind === "kept" ? "4096" : "0" }, more: "location /kept/ { internal; return 200 'person7@mail7.net'; }", says: kind === "https" ? { HTTPS: "on" } : {},
    });
    try {
        const ask = (from, address, more = {}) => visit(port, address, { from, ...more, headers: { ...(zlib ? { "Accept-Encoding": "gzip" } : {}), ...more.headers } });
        let up = 0;
        for (let time = 0; time < 60 && up !== 200; time++) {
            up = (await ask("198.51.100.1", "/").catch(() => ({ status: 0 }))).status;
            if (up !== 200) await pause(250);
        }
        check("the web server runs", up === 200, up);
        if (up !== 200) return;
        const person = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/143", "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document" };
        const people = (text) => /person\d+@/.test(text);
        const holes = ["/api/customers", "/cleared", "/cleared-once", "/closed", "/opened-anew", "/taken-back", "/head-first", "/far-down", "/own-line", "/large-leak"];
        // Where PHP compresses, a website that closes that buffer and goes on says nonsense to everybody.
        for (const address of holes.filter((one) => !(zlib && one === "/closed"))) check(`${address} gives its people to anybody`, people((await ask("198.51.100.7", address)).text));
        // Something that hunts, and something that brings all it has besides. PHP keeps copies of its own of that, so for this one the
        // website is asked beside every request.
        for (const [held, brings] of [["203.0.113.9", {}], ["203.0.113.19", { Cookie: "session=brought", "X-Api-Key": "brought" }]]) {
            const hunts = (address, more = {}) => ask(held, address, { ...more, headers: { ...brings, ...more.headers } });
            await hunts("/?file=..%2F..%2Fetc%2Fpasswd");
            for (const address of holes) {
                const got = await hunts(address);
                const many = new Set(got.text.match(/person\d+@/g) ?? []).size;
                check(`${address} not to something that hunts`, many === 0, `${got.status} ${many} ${got.text.slice(0, 160)}`);
                const spilled = new Set(got.raw.match(/person\d+@/g) ?? []).size;
                check(`${address} nor past what the server says there is`, spilled === 0, `${spilled} ${got.raw.slice(-200)}`);
            }
            for (const address of ["/cleared", "/cleared-once", "/opened-anew", "/taken-back", "/own-line"]) {
                const got = await hunts(address);
                const nothing = got.status === 404 && got.text === "nothing here";
                // With PHP 8 inside Apache, an answer past every buffer can only be stopped by one that has nothing in it.
                check(`${address}: it is told that there is nothing`, (nothing || (!fpm && address.startsWith("/cleared") && got.status === 204 && got.text === "")) && !/disposition/i.test(got.head), `${got.head} ${got.text.slice(0, 80)}`);
                check(`${address}: and one answer, not two`, (got.raw.match(/HTTP\/1\.1 \d/g) ?? []).length === 1, got.raw.slice(0, 600));
            }
            let got = await hunts("/head-first-page");
            check("an ordinary page that is sent in pieces comes whole", got.status === 200 && got.text.endsWith("<p>line 39</p></body></html>") && got.text.startsWith("<html><head>"), `${got.status} ${got.text.slice(-120)}`);
            // What is sent ahead cannot be compressed by PHP any more.
            if (!zlib) check("with no word that anybody else does not get", got.head.replace(/^date: .*$/im, "") === (await ask("198.51.100.7", "/head-first-page")).head.replace(/^date: .*$/im, ""), got.head);
            got = await hunts("/head-first-page?x='");
            check("where something was left out of the address, nothing on the way may keep it", got.status === 200 && (/^cache-control: .*no-store/im.test(got.head) || got.head === ""), got.head);
            for (const [address, page] of [["/opened-anew-page", "<html><body>an ordinary page</body></html>"], ["/own-inside", "<html><body>AN ORDINARY PAGE</body></html>"], ["/", '<html><body>The shop <a href="/about">About</a>']]) {
                got = await hunts(address);
                check(`${address} comes as it is`, got.status === 200 && got.text.startsWith(page), `${got.status} ${got.text.slice(0, 200)}`);
            }
            if (zlib) check("and compressed, as for anybody", /^content-encoding: gzip/im.test(got.head), got.head);
            got = await hunts("/lets-go");
            check("one from a framework that lets its visitor go early comes as well", got.status === 200 && got.text === "<html><body>the whole page</body></html>", `${got.status} ${got.text}`);
            // Where PHP compresses, a website that closes that buffer and goes on says nonsense to everybody, and nothing is taken back.
            const inTwoParts = zlib ? [] : [["/framework-more", "<html><body>a page in two parts</body></html>"]];
            for (const [address, page] of [["/framework", "<html><body>a page of a framework</body></html>"], ...inTwoParts, ["/printed-late", "<html><body>a page that comes at the very end</body></html>"], ["/sent-then-cleared", `<html><body>the beginning, ${zlib ? "something said too early" : ""}and the end</body></html>`]]) {
                const theirs = await ask("198.51.100.7", address);
                got = await hunts(address);
                check(`${address}: a stranger gets the page`, theirs.status === 200 && theirs.text === page, `${theirs.status} ${theirs.text}`);
                check("and so does something that hunts, whole", got.status === 200 && got.text === theirs.text, `${got.status} ${got.text}`);
            }
            for (const address of ["/framework-leak", "/printed-late-leak", ...(zlib ? [] : ["/own-callback"])]) {
                check(`${address} gives its people to anybody`, people((await ask("198.51.100.7", address)).text));
                got = await hunts(address);
                check("and not to something that hunts", !people(got.raw) && !people(got.text) && [204, 401, 404].includes(got.status), `${got.status} ${got.text}`);
            }
            got = await hunts("/large");
            check("and a long one", got.status === 200 && got.text.length === 3000000, `${got.status} ${got.text.length}`);
            got = await hunts("/handed-out");
            check("a file that the server is told to hand out does not go out", got.status === 404 && !people(got.raw) && !/x-sendfile|x-accel-redirect/i.test(got.head), got.raw.slice(0, 300));
            for (const sent of ["/spelled/%D0%BA%D0%BE%D1%82/", "/spelled/кот"]) {
                got = await hunts(sent);
                check(`an address in another alphabet stays the address it is: ${sent}`, got.status === 200 && got.text === (await ask("198.51.100.7", sent)).text, `${got.status} ${got.text}`);
            }
            got = await hunts("/spelled/%D0%BA%D0%BE%D1%82%27");
            check("and one with something odd in it is one that the website has not got", /^\/spelled\/c[0-9a-f]{9}$/.test(Buffer.from(got.text, "hex").toString()), Buffer.from(got.text, "hex").toString());
            got = await hunts("/from");
            check("it sees no more than anybody, whoever asks for it", got.text === "what everybody sees", got.text);
            got = await hunts("/events");
            check("what never ends does not begin", !people(got.raw) && got.ms < 2500, `${Math.round(got.ms)} ms ${got.raw.slice(0, 200)}`);
            // Nothing of what it sends gets to the website, by whatever way that asks PHP for it.
            docker("exec", php, "rm", "-f", "/tmp/brought");
            const FORM = { "Content-Type": "application/x-www-form-urlencoded" };
            const sends = [["GET", "?x=%27brought"], ["GET", "", { Authorization: "Bearer brought" }], ["GET", "", { Cookie: "a=brought" }], ["GET", "", FORM, "b=brought"], ["HEAD", "?x=%27brought"], ["OPTIONS", "", { "X-Brought": "1" }], ["POST", "", FORM, "b=brought"], ["POST", "?x=brought", { "Content-Type": "application/json" }, '{"b":"brought"}'], ["PUT", "", FORM, "b=brought"], ["DELETE", "?x=brought"]];
            for (const [method, query, headers = {}, body = ""] of sends) {
                const what = `${method} /copies${query} ${JSON.stringify(headers)} ${body}`;
                if (held === "203.0.113.9") {
                    await ask("198.51.100.7", `/copies${query}`, { method, headers, body });
                    check(`anybody's gets to the website: ${what}`, docker("exec", php, "sh", "-c", "cat /tmp/brought && rm /tmp/brought").trim() === method);
                }
                got = await hunts(`/copies${query}`, { method, headers, body });
                check(`and nothing of it does from something that hunts: ${what}`, docker("exec", php, "sh", "-c", "cat /tmp/brought 2>/dev/null; true").trim() === "" && (method === "HEAD" || got.text.includes("nothing came along") || method === "PUT" || method === "DELETE"), `${got.status} ${got.text}`);
            }
            await ask("198.51.100.7", "/filtered-login", { method: "POST", headers: FORM, body: "user=ana&password=wrong" });
            got = await hunts("/filtered-login", { method: "POST", headers: FORM, body: "user=ana&password=right" });
            check("a sign-in is never the one that was sent, not even the right one", got.status === 403 && got.text.includes("Sign in, please"), `${got.status} ${got.text}`);
            const keyed = { headers: { Authorization: "Bearer right" } };
            check("a key opens the door for anybody who has it", (await ask("198.51.100.7", "/api/keyed", keyed)).text.includes("staff only"));
            const [stranger, itsOwn] = [await ask("198.51.100.7", "/api/keyed"), await hunts("/api/keyed", keyed)];
            check("and not for something that hunts, which gets what a stranger gets", itsOwn.status === 401 && itsOwn.text === stranger.text && itsOwn.head.replace(/^date: .*$/im, "") === stranger.head.replace(/^date: .*$/im, ""), `${itsOwn.status} ${itsOwn.text} ${itsOwn.head} | ${stranger.head}`);
            for (let again = 0; again < 3; again++) {
                const head = await hunts("/api/customers", { method: "HEAD" });
                if (again === 0) check("asked for the headers alone, it gets those that go with being told to sign in", head.status === 401 && head.raw.endsWith("\r\n\r\n"), head.raw);
            }
        }
        // Many requests at once would keep every process of a small website busy, waiting for one another.
        const together = await Promise.all(Array.from({ length: 12 }, () => ask("203.0.113.19", "/slow", { headers: { Cookie: "a=b" } })));
        const slow = together.filter((one) => one.status === 200 && one.text.includes("it takes its time")).length;
        check("of many requests at once a few are answered, and the others are told to come later", slow >= 1 && together.every((one) => [200, 429].includes(one.status)) && together.some((one) => one.status === 429), together.map((one) => one.status).join(" "));

        // The service does not answer: nobody who uses the website may notice. Its list is due with the very next request.
        const due = () => docker("exec", php, "sh", "-c", "rm -f /tmp/kept/pack.php /tmp/kept/refreshing.php");
        // Beside nginx it is asked for once the visitor is gone, which keeps one process busy for a while. Once is enough to see it.
        const dueAgain = () => fpm || due();
        // What the twelve from before still keep busy is over by then: the first click would wait for a process to be free, on a small machine for a second.
        await pause(2500);
        due();
        const clicks = [];
        let cookie = "";
        for (let click = 0; click < 6; click++) {
            const answer = await ask("198.51.100.8", "/cart", { headers: { ...person, ...(cookie === "" ? {} : { Cookie: cookie }) } });
            cookie = /^set-cookie: (PHPSESSID=[^;]+)/im.exec(answer.head)?.[1] ?? cookie;
            clicks.push([answer.ms, answer.text]);
        }
        check("a customer who puts six things into their cart waits for nothing, and has six", clicks.every(([ms]) => ms < 900) && clicks.at(-1)[1] === "in the cart: 6", JSON.stringify(clicks));
        // The same where an object keeps the cart, and writes it down when PHP lets it go. The list is due again with some of the clicks.
        for (const [who, more] of [["a customer", person], ["an app", {}]]) {
            const others = [];
            cookie = "";
            for (let click = 0; click < 6; click++) {
                if (click % 2 === 1) dueAgain();
                const answer = await ask(who === "an app" ? "198.51.100.30" : "198.51.100.31", "/cart-object", { headers: { ...more, ...(cookie === "" ? {} : { Cookie: cookie }) } });
                cookie = /^set-cookie: (PHPSESSID=[^;]+)/im.exec(answer.head)?.[1] ?? cookie;
                others.push([Math.round(answer.ms), answer.text]);
            }
            check(`${who} whose cart is written down at the very end has six things in it as well`, others.at(-1)[1] === "in the cart: 6" && (who === "an app" || others.every(([ms]) => ms < 900)), JSON.stringify(others));
        }
        dueAgain();
        const http1 = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) Version/18.2 Mobile/15E148 Safari/604.1", "Accept-Language": "es" };
        let got = await ask("198.51.100.9", "/", { headers: http1 });
        if (kind !== "https") check("nor a phone on a website without https", got.ms < 900, got.ms);
        dueAgain();
        got = await ask("198.51.100.10", "/api/webhooks/pay", { method: "POST", body: "{}", headers: { "User-Agent": "Stripe/1.0" } });
        check("nor a payment service that reports a payment", got.ms < 900, got.ms);
        dueAgain();
        const waited = [];
        for (let program = 0; program < 6; program++) waited.push((await ask(`198.51.100.${20 + program}`, "/")).ms);
        check(fpm ? "nor a program" : "a program waits now and then, for two seconds at most", waited.every((ms) => ms < (fpm ? 900 : 2900)) && waited.filter((ms) => ms > 900).length <= 1, waited.join(" "));

        const log = complaintsOf(php);
        check("PHP has nothing to complain about", log === "", log);
    } finally {
        if (process.env.KEEP === undefined) gone(...names);
    }
}

/** Where PHP has one process, nobody can be asked anything beside a request. Nobody may be kept waiting for that. */
async function playAlone(port) {
    const php = `${NAMES}-srv-${port}`;
    const check = (what, right, shown = "") => {
        console.log(`  ${right ? "ok  " : "FAIL"}  one process: ${what}${right ? "" : `   [${shown}]`}`);
        if (!right) failures.push(`one process: ${what}`);
    };
    const names = startWebsite({ name: php, port, image: "wordpress:php8.4-fpm", file: "test/stories/website.php", processes: 1 });
    try {
        const ask = (from, address, more = {}) => visit(port, address, { from, ...more });
        for (let time = 0; time < 60 && (await ask("198.51.100.1", "/").catch(() => ({}))).status !== 200; time++) await pause(250);
        await ask("203.0.113.9", "/?file=..%2F..%2Fetc%2Fpasswd");
        await pause(100);
        const sends = () => ask("203.0.113.9", "/note", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "note=1" });
        const [first, second] = [await sends(), await sends()];
        check("what something that hunts sends is refused all the same", [first, second].every((one) => one.status === 403) && docker("exec", php, "sh", "-c", "cat /tmp/noted 2>/dev/null; true").trim() === "", `${first.status} ${second.status}`);
        check("the first time takes a moment, and the next does not", first.ms < 4500 && second.ms < 500, `${first.ms} ${second.ms}`);
        const got = await ask("203.0.113.9", "/seen?a=1", { headers: { Cookie: "session=1", Authorization: "Bearer x" } });
        check("what it reads it gets as a stranger", got.status === 200 && JSON.stringify(JSON.parse(got.text).cookie) === "[]" && JSON.parse(got.text).said.length === 0 && got.ms < 500, `${got.status} ${got.text} ${got.ms}`);
        const others = await ask("198.51.100.8", "/");
        check("nobody else waits", others.status === 200 && others.ms < 500, `${others.status} ${others.ms}`);
        check("PHP has nothing to complain about", complaintsOf(php) === "", complaintsOf(php));
    } finally {
        if (process.env.KEEP === undefined) gone(...names);
    }
}

await Promise.all([...IMAGES.map((image, at) => play(image, PORTS + 30 + at)), playAlone(PORTS + 29)]);
silent.close();
silent.closeAllConnections();
console.log(failures.length === 0 ? "\nALL OF IT WORKS." : `\n${failures.length} FAILED:\n  - ${failures.join("\n  - ")}`);
process.exit(failures.length === 0 ? 0 : 1);
