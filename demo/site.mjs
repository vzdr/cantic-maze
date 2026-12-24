// A tiny website with the plugin installed, for trying the maze on your own machine.
//
//   CANTIC_SITE_KEY=<key> CANTIC_ENDPOINT=http://127.0.0.1:8787 PORT=3100 node demo/site.mjs
//
// It is the same shop as demo/next-shop, by the same rules (next-shop/lib/shop.js), as a plain
// Node server. With DEMO_TRUST_PROXY=1 it takes a visitor's address from X-Forwarded-For, so that
// requests sent from this machine can stand for visitors from elsewhere.
import { createServer } from "node:http";

import { createDecoy } from "../dist/core.js";
import { decoyNode } from "../dist/node.js";
import { answer, note, reached, STAFF } from "./next-shop/lib/shop.js";

const decoy = decoyNode({ trustProxy: process.env.DEMO_TRUST_PROXY === "1" }); // the one line
const helpers = process.env.CANTIC_SITE_KEY
    ? createDecoy({ siteKey: process.env.CANTIC_SITE_KEY, endpoint: process.env.CANTIC_ENDPOINT })
    : null;

function send(res, status, type, body) {
    res.statusCode = status;
    res.setHeader("content-type", type);
    res.end(body);
}

const page = async (res, title) => send(res, 200, "text/html; charset=utf-8", `<html lang="en"><body><h1>${title}</h1><footer><a class="foot" href="/pricing">Pricing</a><a class="foot" href="/login">Sign in</a></footer>${helpers ? await helpers.tunnelsHtml() : ""}</body></html>`);

function readBody(req) {
    return new Promise((resolve) => {
        let text = "";
        req.on("data", (chunk) => (text += chunk.toString()));
        req.on("end", () => resolve(text));
    });
}

createServer((req, res) => {
    void decoy(req, res, async () => {
        const url = new URL(req.url ?? "/", "http://demo.invalid");
        const cookie = req.headers.cookie ?? "";
        if (url.pathname === "/__reached") {
            // The shop's own log, for showing what did and did not get through.
            send(res, 200, "application/json; charset=utf-8", JSON.stringify(reached()));
            return;
        }
        const body = req.method === "GET" || req.method === "HEAD" ? "" : await readBody(req);
        note({ method: req.method, address: req.url, cookie, ours: "x-decoy-inner" in req.headers, body });

        if (url.pathname.startsWith("/api/")) {
            const said = answer({ method: req.method, pathname: url.pathname, search: url.search, cookie, body, key: req.headers["x-api-key"] });
            if (said.setCookie) {
                res.setHeader("set-cookie", said.setCookie);
            }
            send(res, said.status, "application/json; charset=utf-8", JSON.stringify(said.body));
        } else if (url.pathname === "/" || url.pathname === "/pricing") {
            await page(res, `Demo shop ${url.pathname}`);
        } else if (url.pathname === "/robots.txt") {
            send(res, 200, "text/plain; charset=utf-8", "User-agent: *\nDisallow: /cart\n");
        } else if (url.pathname === "/account") {
            if (cookie.includes(STAFF)) {
                await page(res, "Your account");
            } else {
                res.statusCode = 302;
                res.setHeader("location", "/login");
                res.end();
            }
        } else if (url.pathname === "/login") {
            await page(res, "Sign in");
        } else {
            send(res, 404, "text/plain; charset=utf-8", "the demo shop's own not-found page");
        }
    });
}).listen(Number(process.env.PORT ?? 3100), "127.0.0.1");
