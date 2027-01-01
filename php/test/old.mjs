// A website on a PHP that is too old for the plugin, with the plugin loaded before every page: it goes on as if
// nothing were there, and its log says once why. PHP reads a whole file before it runs the first line of it, so one
// word in standalone.php that it does not know would be an error page instead of every page.
// Needs Docker: node php/test/old.mjs
import { docker, gone, NAMES, pause, PORTS, root } from "./containers.mjs";

const PAGE = "a page of the website";
const TOO_OLD = ["5.6", "7.0", "7.1", "7.3"];
let wrong = 0;
const check = (what, right, shown) => {
    console.log(`  ${right ? "ok  " : "FAIL"}  ${what}${right ? "" : `   [${JSON.stringify(shown).slice(0, 300)}]`}`);
    wrong += right ? 0 : 1;
};

async function visit(version, port) {
    const name = `${NAMES}-old-${version.replace(".", "-")}`;
    gone(name);
    // Everything that PHP has to say comes onto the page here, so that nothing of it is missed.
    const settings = ["auto_prepend_file=/maze/cantic-maze/standalone.php", "display_errors=1", "error_reporting=-1", "log_errors=1", "error_log=/tmp/said"].flatMap((one) => ["-d", one]);
    docker("run", "-d", "--name", name, "-p", `127.0.0.1:${port}:80`, "-v", `${root}:/maze:ro`, `php:${version}-cli-alpine`, "sh", "-c", `mkdir /site && printf '%s' '<?php echo "${PAGE}", isset($error) ? " and a variable of ours" : "";' > /site/index.php && exec php "$@"`, "sh", ...settings, "-S", "0.0.0.0:80", "-t", "/site");
    const shown = [];
    for (let tries = 0; tries < 60 && shown.length < 3; tries++) {
        const answer = await fetch(`http://127.0.0.1:${port}/`).then(async (one) => `${one.status} ${await one.text()}`, () => null);
        if (answer === null) await pause(250); else shown.push(answer);
    }
    // The page that a web server is sent to for what is not there, by itself.
    const missing = docker("exec", name, "sh", "-c", "php -d display_errors=1 -d error_reporting=-1 -d log_errors=0 /maze/cantic-maze/missing.php");
    const log = docker("exec", name, "sh", "-c", "cat /tmp/said 2>/dev/null || true");
    gone(name);
    return { shown, missing, told: log.split("\n").filter((line) => line.includes("Cantic Maze")) };
}

const versions = [...TOO_OLD, "7.4"];
const seen = await Promise.all(versions.map((version, index) => visit(version, PORTS + 80 + index)));
for (const [index, version] of versions.entries()) {
    const { shown, missing, told } = seen[index];
    check(`PHP ${version}: every page is the website's own, letter by letter`, shown.length === 3 && shown.every((one) => one === `200 ${PAGE}`), shown);
    check(`PHP ${version}: what is not there gets the usual page, and nothing else`, /^<!DOCTYPE HTML[^]*The requested URL was not found on this server\.<\/p>\n<\/body><\/html>\n?$/.test(missing), missing);
    if (TOO_OLD.includes(version)) check(`PHP ${version}: its log says once that the plugin needs a newer one`, told.length === 1 && told[0].includes("needs PHP 7.4 or newer") && told[0].includes(`PHP ${version}`), told);
    else check(`PHP ${version}: is new enough, and nothing is said`, told.length === 0, told);
}
console.log(wrong === 0 ? "ALL OF IT is right" : `${wrong} FAILED`);
process.exit(wrong === 0 ? 0 : 1);
