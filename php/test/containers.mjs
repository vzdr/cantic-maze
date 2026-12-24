// PHP the way websites really run it, inside Apache and beside nginx, and requests that are read letter
// by letter. For the tests beside this file.
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as net from "node:net";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const DOCKER = (process.env.DOCKER ?? "docker").split(" ");
/** The folder php/, which the containers see as /decoy. */
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Several of these tests can run at the same time, each with names and ports of its own: the first of a hundred. */
export const PORTS = Number(process.env.DECOY_PORTS ?? 47800);
export const NAMES = process.env.DECOY_NAMES ?? "decoy";

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const docker = (...command) => execFileSync(DOCKER[0], [...DOCKER.slice(1), ...command], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });
/** The websites that a maze service has on its books: all of them in one file, and what has changed since in the journals beside it, line by line. */
export const websitesIn = (data) => {
    const [whole, all] = [path.join(data, "sites.json"), new Map()];
    for (const site of fs.existsSync(whole) ? JSON.parse(fs.readFileSync(whole, "utf8")) : []) all.set(site.key, site);
    for (const journal of fs.readdirSync(data).filter((name) => /^sites-\d+\.journal$/.test(name)).sort()) {
        // Each line has a check sum in front.
        for (const line of fs.readFileSync(path.join(data, journal), "utf8").split("\n").filter(Boolean)) {
            const { site, gone } = JSON.parse(line.slice(9));
            if (site !== undefined) all.set(site.key, site);
            if (gone !== undefined) all.delete(gone);
        }
    }
    return [...all.values()];
};
export const shell = (command) => execFileSync("sh", ["-c", command.replaceAll("$DOCKER", DOCKER.join(" "))], { encoding: "utf8" });
export const gone = (...names) => {
    for (const name of names) {
        try {
            docker("rm", "-fv", name);
        } catch {
            // There was none.
        }
    }
};

/**
 * Starts a website whose every address is answered by one file in PHP. image has Apache or PHP-FPM in it already;
 * of the WordPress in there nothing is started. more is what else nginx is told, processes how many PHP has
 * beside it, and says what the web server says to PHP besides. Its names are given back.
 */
export function startWebsite({ name, port, image, file, settings = {}, ini = {}, more = "", processes = 5, says = {} }) {
    const nginx = `${name}-nginx`;
    gone(nginx, name);
    const environment = Object.entries({ DECOY: "/decoy/cantic-decoy/standalone.php", CANTIC_FOLDER: "/tmp/kept", CANTIC_TRUST_PROXY: "1", ...settings }).flatMap(([key, value]) => ["-e", `${key}=${value}`]);
    const said = Object.entries({ display_errors: "1", error_reporting: "-1", ...ini }).map(([key, value]) => `${key}=${value}\\n`).join("");
    const begin = `mkdir -p /site && cp /decoy/${file} /site/index.php && echo 'a file of the website' > /site/notes.txt && printf '${said}' > /usr/local/etc/php/conf.d/all.ini && `;
    const run = ["run", "-d", "--name", name, "-p", `${port}:80`, "--add-host", "host.docker.internal:host-gateway", ...environment, "-v", `${root}:/decoy:ro`];
    if (image.includes("fpm")) {
        docker(...run, "-v", "/site", "--entrypoint", "sh", image, "-c", `${begin} printf '[www]\\npm = static\\npm.max_children = ${processes}\\n' > /usr/local/etc/php-fpm.d/zz-all.conf && exec php-fpm`);
        const conf = `server { listen 80; root /site; location = /notes.txt { } location / { fastcgi_pass 127.0.0.1:9000; include fastcgi_params; fastcgi_param SCRIPT_FILENAME /site/index.php; fastcgi_param SCRIPT_NAME /index.php; ${Object.entries(says).map(([key, value]) => `fastcgi_param ${key} ${value};`).join(" ")} } ${more} }`;
        docker("run", "-d", "--name", nginx, "--network", `container:${name}`, "nginx:alpine", "sh", "-c", `mkdir -p /site && echo 'a file of the website' > /site/notes.txt && echo "${conf.replaceAll("$", "\\$")}" > /etc/nginx/conf.d/default.conf && exec nginx -g 'daemon off;'`);
        return [nginx, name];
    }
    docker(...run, "--entrypoint", "sh", image, "-c", `${begin} sed -i 's#/var/www/html#/site#g' /etc/apache2/sites-available/000-default.conf /etc/apache2/apache2.conf && echo '<Directory /site>\nRequire all granted\nFallbackResource /index.php\n</Directory>${Object.entries(says).map(([key, value]) => `\nSetEnv ${key} ${value}`).join("")}' >> /etc/apache2/apache2.conf && rm -f /etc/apache2/conf-enabled/remoteip.conf; exec apache2-foreground`);
    return [name];
}

/** What PHP and the web server complain about. */
export const complaintsOf = (name) => shell(`$DOCKER logs ${name} 2>&1 | grep -iE "warning|notice:|deprecated|fatal|segfault|exit signal" | grep -v "NOTICE: \\|AH0\\|\\[notice\\]" | head -5; true`).trim();

/**
 * One request, written by hand, and its answer to the letter: status and heads as they came, raw all that came,
 * and text what a client makes of it, no more than the server said there would be.
 */
export const visit = (port, address, { from = "", method = "GET", headers = {}, body = "" } = {}) =>
    new Promise((resolve, reject) => {
        const started = process.hrtime.bigint();
        const socket = net.connect(port, "127.0.0.1");
        const all = { Host: "shop.example.com", ...(from === "" ? {} : { "X-Forwarded-For": from }), "User-Agent": "curl/8.7", Connection: "close", ...headers, ...(body === "" ? {} : { "Content-Length": Buffer.byteLength(body) }) };
        socket.write(`${method} ${address} HTTP/1.1\r\n${Object.entries(all).filter(([, value]) => value !== undefined).map(([name, value]) => `${name}: ${value}\r\n`).join("")}\r\n${body}`);
        const pieces = [];
        socket.on("data", (piece) => pieces.push(piece));
        socket.on("error", reject);
        socket.on("close", () => {
            const raw = Buffer.concat(pieces).toString("latin1");
            const cut = raw.indexOf("\r\n\r\n");
            const [status, ...heads] = raw.slice(0, cut).split("\r\n");
            const says = (name) => heads.find((line) => line.toLowerCase().startsWith(`${name}: `))?.slice(name.length + 2);
            let text = raw.slice(cut + 4);
            if (/^chunked/i.test(says("transfer-encoding") ?? "")) {
                let whole = "";
                for (let at = 0; at < text.length; ) {
                    const end = text.indexOf("\r\n", at);
                    const size = parseInt(text.slice(at, end), 16);
                    if (!(size > 0)) break;
                    whole += text.slice(end + 2, end + 2 + size);
                    at = end + 4 + size;
                }
                text = whole;
            } else if (says("content-length") !== undefined) {
                text = text.slice(0, Number(says("content-length")));
            }
            if (/^gzip/i.test(says("content-encoding") ?? "") && text !== "") {
                try {
                    text = gunzipSync(Buffer.from(text, "latin1")).toString("latin1");
                } catch {
                    text = `not what it says it is: ${text.length}`;
                }
            }
            resolve({ status: Number(status.slice(9, 12)), said: status, heads, head: heads.join("\n"), text: Buffer.from(text, "latin1").toString("utf8"), raw, ms: Number(process.hrtime.bigint() - started) / 1e6 });
        });
    });
