// The demo shop behind our Cloudflare Worker, in Cloudflare's own engine (workerd). The shop itself is the plain Node one, and
// the Worker is the one line that the README gives.
//
//   npm run build
//   node demo/worker-shop.mjs <folder>                 makes it ready there
//   PORT=3200 node demo/worker-shop.mjs <folder> run   runs it, with CANTIC_SITE_KEY and CANTIC_ENDPOINT as the Worker's settings
//
// compare.mjs plays on it. Without a site key the Worker passes everything on: that is the shop without the plugin.
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import { createRequire } from "node:module";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const folder = path.resolve(process.argv[2] ?? "");
if (process.argv[2] === undefined) {
    console.error("Say which folder to make it in.");
    process.exit(1);
}
const WORKER = path.join(folder, "worker.js");

function makeReady() {
    const run = (command, args, cwd) => {
        const { status, stdout, stderr } = spawnSync(command, args, { cwd, encoding: "utf8" });
        if (status !== 0) {
            console.error(`${command} ${args.join(" ")}\n${stdout}${stderr}`);
            process.exit(1);
        }
        return stdout;
    };
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "package.json"), '{ "private": true, "type": "module" }\n');
    fs.writeFileSync(path.join(folder, "index.js"), 'export { default } from "@cantic/decoy/cloudflare";\n');
    const [{ filename }] = JSON.parse(run("npm", ["pack", "--json", "--pack-destination", folder], root));
    run("npm", ["install", "--no-audit", "--no-fund", `./${filename}`, "miniflare@4", "esbuild"], folder);
    run(path.join(folder, "node_modules/.bin/esbuild"), ["index.js", "--bundle", "--format=esm", "--platform=neutral", "--main-fields=module,main", "--conditions=workerd,worker,import", "--minify", `--outfile=${WORKER}`, "--allow-overwrite"], folder);
    console.log(`The shop is ready in ${folder}. The whole Worker is ${Math.ceil(fs.statSync(WORKER).size / 1024)} KB.`);
}

/** Headers that belong to one connection, and are written anew for the next. */
const OF_ONE_LEG = /^(?:transfer-encoding|connection|keep-alive|content-length|host)$/i;
const pairs = (raw) => Array.from({ length: raw.length / 2 }, (_, at) => [raw[2 * at], raw[2 * at + 1]]).filter(([name]) => !OF_ONE_LEG.test(name));
const wholeOf = async (stream) => {
    const parts = [];
    for await (const part of stream) {
        parts.push(part);
    }
    return Buffer.concat(parts);
};

async function serve(port) {
    const { Miniflare, Response } = createRequire(path.join(folder, "index.js"))("miniflare");
    const { CANTIC_SITE_KEY = "", CANTIC_ENDPOINT = "" } = process.env;
    const shop = spawn(process.execPath, [path.join(root, "demo/site.mjs")], { env: { PATH: process.env.PATH, PORT: String(port + 1000) }, stdio: "ignore" });
    ["SIGTERM", "SIGINT"].forEach((signal) => process.on(signal, () => process.exit(0)));
    process.on("exit", () => shop.kill());

    /** Whatever the Worker asks for comes by here: the maze service, and otherwise the shop behind it. */
    async function outboundService(request) {
        const url = new URL(request.url);
        const at = CANTIC_ENDPOINT !== "" && url.origin === new URL(CANTIC_ENDPOINT).origin ? url.port : port + 1000;
        const body = Buffer.from(await request.arrayBuffer());
        return new Promise((resolve) => {
            const headers = { ...Object.fromEntries([...request.headers].filter(([name]) => !OF_ONE_LEG.test(name))), host: url.host, ...(body.length > 0 ? { "content-length": body.length } : {}) };
            const asked = http.request({ host: "127.0.0.1", port: at, method: request.method, path: url.pathname + url.search, headers }, async (answer) => {
                const said = await wholeOf(answer);
                resolve(new Response([204, 304].includes(answer.statusCode) || request.method === "HEAD" ? null : said, { status: answer.statusCode, headers: pairs(answer.rawHeaders) }));
            });
            asked.on("error", () => resolve(new Response("nothing answers there", { status: 502 })));
            asked.end(body);
        });
    }

    const engine = new Miniflare({ modules: true, script: fs.readFileSync(WORKER, "utf8"), compatibilityDate: "2026-07-01", bindings: { CANTIC_SITE_KEY, CANTIC_ENDPOINT }, outboundService });
    await engine.ready;
    http.createServer(async (request, response) => {
        const body = await wholeOf(request);
        // Cloudflare tells a Worker itself whose request it is, whatever that says.
        const headers = pairs(request.rawHeaders).filter(([name]) => !/^(?:x-forwarded-for|cf-.*)$/i.test(name));
        headers.push(["cf-connecting-ip", String(request.headers["x-forwarded-for"] ?? "192.0.2.9")]);
        const answer = await engine.dispatchFetch(`http://${request.headers.host}${request.url}`, { method: request.method, headers, redirect: "manual", ...(body.length > 0 ? { body } : {}) });
        response.writeHead(answer.status, [...answer.headers].filter(([name]) => !OF_ONE_LEG.test(name) && name !== "content-encoding"));
        response.end(Buffer.from(await answer.arrayBuffer()));
    }).listen(port, "127.0.0.1");
}

if (process.argv[3] === "run") {
    await serve(Number(process.env.PORT));
} else {
    makeReady();
}
