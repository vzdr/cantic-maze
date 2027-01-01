import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
    copiesAt,
    everyPlace,
    filesNaming,
    FOR_WORDPRESS,
    hearsOfMissing,
    installsWithoutLine,
    isWordPress,
    LINE_BY_HAND,
    linesForMissing,
    linkedTo,
    MADE,
    namedIn,
    notFoundFile,
    pageForMissing,
    phpBelow,
    phpIn,
    pluginFrom,
    putFolder,
    saidOfMissing,
    setUpAbove,
    SHUT,
    siteKeyFile,
    theLineIn,
    unzipped,
    withLine,
    withoutLine,
    withoutOurs,
    withoutTheirs,
} from "../src/php.js";
import { handedOut, zipOf } from "./handed-out.js";

/** A file of the plugin for PHP. In our own repository that lies beside this one, and in the public one inside it. */
const ofPhp = (name: string): string => {
    const here = path.dirname(new URL(import.meta.url).pathname);
    return fs.readFileSync(["../../php", "../php"].map((folder) => path.join(here, folder, name)).find((file) => fs.existsSync(file)) ?? name, "utf8");
};
/** What the website itself puts the line into, and how (php/test/setup.php). */
const { beginnings, systems } = JSON.parse(ofPhp("test/websites.json")) as {
    beginnings: { what: string; code: string; becomes: string }[];
    systems: { system: string; files: Record<string, string>; places: string[] }[];
};

let folders: string[] = [];
afterEach(() => {
    folders.forEach((folder) => fs.rmSync(folder, { recursive: true, force: true }));
    folders = [];
});
function website(files: Record<string, string>): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-php-site-"));
    folders.push(dir);
    for (const [name, content] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
        fs.writeFileSync(path.join(dir, name), content);
    }
    return dir;
}

describe("the line that loads the plugin", () => {
    it.each(beginnings.map(({ what, ...one }) => [what, one] as const))("stands where the website itself would put it: %s", (_what, { code, becomes }) => {
        expect(withLine("index.php", code, "cantic-maze-1a2b")).toBe(becomes);
        expect(withLine("index.php", becomes, "cantic-maze-1a2b")).toBe(becomes);
        expect(withoutLine(becomes)).toBe(code);
    });

    it("leads to the plugin's folder from wherever the file is", () => {
        const way = (file: string, folder: string) => /__DIR__ \. '([^']*)\/standalone\.php'/.exec(withLine(file, "<?php\n", folder) ?? "")?.[1];
        expect(way("public/index.php", "cantic-maze")).toBe("/../cantic-maze");
        expect(way("index.php", "cantic-maze-1a2b")).toBe("/cantic-maze-1a2b");
        expect(way("public/index.php", "public/cantic-maze-1a2b")).toBe("/cantic-maze-1a2b");
        expect(way("web/sites/default/settings.php", "cantic-maze")).toBe("/../../../cantic-maze");
    });

    it("takes the place of one that leads to an older folder", () => {
        const older = withLine("index.php", "<?php\necho 1;\n", "cantic-maze-0000") ?? "";
        expect(withLine("index.php", older, "cantic-maze-1111")).toBe(withLine("index.php", "<?php\necho 1;\n", "cantic-maze-1111"));
    });

    it.each([
        ["an encoded file", "<?php //0046a\nif(!extension_loaded('ionCube Loader')){die('x');}\n"],
        ["one with something behind its code", "<?php\necho 1;\n__HALT_COMPILER();binary"],
        ["short tags, which many a PHP does not know", "<?\necho 1;\n"],
        ["ticks up to a word at the end", "<?php\ndeclare(ticks=1):\necho 1;\nenddeclare;\n"],
        ["words that nobody has written like this", "<?php\nnamespace App\\Front /* ( */ ) ;\n"],
    ])("is not put in where that is not sure to work: %s", (_what, code) => {
        expect(withLine("index.php", code, "cantic-maze-1a2b")).toBeNull();
    });

    it("is not misled by what a comment says, or by names of the code's own", () => {
        const after = (code: string) => (withLine("index.php", code, "x") ?? "").split("@include")[0];
        expect(after("<?php\n// declare(strict_types=1);\n# namespace App;\n/* namespace Other; */\necho 1;\n")).toBe("<?php\n");
        expect(after("<?php\n#[Attribute]\nclass A {}\n")).toBe("<?php\n");
        expect(after("<?php\nnamespace\\work();\n")).toBe("<?php\n");
        expect(after("<?php\ndeclared();\n")).toBe("<?php\n");
        expect(after("<?php /* namespace A; */ declare(strict_types=1, encoding='UTF-8'); // yes\nnamespace B;\necho 1;\n")).toBe("<?php /* namespace A; */ declare(strict_types=1, encoding='UTF-8'); // yes\nnamespace B;\n");
        // Comments without an end do not keep anybody busy.
        const began = performance.now();
        withLine("index.php", `<?php\n${"/* ".repeat(50_000)}`, "x");
        withLine("index.php", `<?php\n${"# \n".repeat(50_000)}`, "x");
        withoutTheirs(`<?php\n${"/* ".repeat(50_000)}\nrequire __DIR__ . '/cantic-maze/standalone.php';\n`);
        expect(performance.now() - began).toBeLessThan(1_000);
    });

    it("is the one that is handed out for putting it in by hand", () => {
        expect(withLine("index.php", "<?php\necho 1;\n", "cantic-maze")).toBe(`<?php\n${LINE_BY_HAND}\necho 1;\n`);
        expect(ofPhp("cantic-maze/lib/Setup.php")).toContain("private const SAYS = '/* Cantic Maze. To take it out, delete its folder: then this line does nothing. */';");
    });

    it("is said with the place where it stands, for the same file somewhere else", () => {
        const said = (code: string) => theLineIn(withLine("index.php", code, "cantic-maze") ?? "");
        expect(said("<?php\n\n// Front\necho 1;\n")).toEqual({ line: LINE_BY_HAND, where: 'right after "<?php"' });
        expect(said("<?php  // Moodle configuration file\n")).toEqual({ line: LINE_BY_HAND, where: 'right after "<?php"' });
        expect(said("<?php\n\ndeclare(strict_types=1);\n\nnamespace App;\n\necho 1;\n")).toEqual({ line: LINE_BY_HAND, where: 'right after "namespace App;"' });
        expect(said("<?php declare(strict_types=1); echo 1;")).toEqual({ line: LINE_BY_HAND, where: 'right after "<?php declare(strict_types=1);"' });
        expect(said("<html>\n")).toEqual({ line: expect.stringMatching(/^<\?php\n@include [^\n]*\n\?>$/), where: "at its very top" });
    });

    it.each([
        ["in the file's second line", "<?php\nrequire __DIR__ . '/cantic-maze/standalone.php';\necho 1;\n", "<?php\necho 1;\n"],
        ["further down, behind remarks and declare", "<?php\n// Ours.\ndeclare(strict_types=1);\n\n/* First of all: */\n    require_once(__DIR__ . \"/../cantic-maze/standalone.php\");\r\nnamespace App;\n", "<?php\n// Ours.\ndeclare(strict_types=1);\n\n/* First of all: */\nnamespace App;\n"],
        ["as the last one", "<?php\ninclude __DIR__ . '/cantic-maze-0123456789ab/standalone.php';", "<?php\n"],
        ["in tags of its own", "<?php require __DIR__ . '/cantic-maze/standalone.php'; ?>\n<!DOCTYPE html>\n", "<!DOCTYPE html>\n"],
    ])("goes out as it was handed out before: %s", (_what, code, own) => {
        expect(withoutTheirs(code)).toBe(own);
    });

    it.each([
        ["after other code", "<?php\nob_start();\nrequire __DIR__ . '/cantic-maze/standalone.php';\n"],
        ["behind a condition", "<?php\nif (PHP_SAPI !== 'cli')\n    require __DIR__ . '/cantic-maze/standalone.php';\necho 1;\n"],
        ["in a line with something else", "<?php require __DIR__ . '/cantic-maze/standalone.php'; require 'app.php';\n"],
        ["with a way that nobody can read here", "<?php\nrequire MAZE . '/cantic-maze/standalone.php';\n"],
        ["for a folder that is only called like it", "<?php\nrequire __DIR__ . '/cantic-maze-notes/standalone.php';\n"],
        ["in a page without PHP before it", "<html>\nrequire __DIR__ . '/cantic-maze/standalone.php';\n"],
    ])("stays where its owner has made it their own: %s", (_what, code) => {
        expect(withoutTheirs(code)).toBe(code);
    });
});

describe("a website in PHP, by its folder", () => {
    it.each(systems.map(({ system, ...one }) => [system, one] as const))("goes in at the places of a %s", (system, { files, places }) => {
        expect(phpIn(website(files))).toEqual({ system: system === "Drupal" ? "Drupal" : system, seen: "", places, folder: expect.stringMatching(/^cantic-maze-[0-9a-f]{12}$/), isThere: false });
        // The same where it lies in a folder of its repository.
        const inside = phpIn(website(Object.fromEntries(Object.entries(files).map(([name, text]) => [`public_html/${name}`, text]))));
        expect(inside).toMatchObject({ system, places: places.map((place) => `public_html/${place}`), folder: expect.stringMatching(/^public_html\/cantic-maze-[0-9a-f]{12}$/) });
    });

    const LARAVEL = "<?php\n\nuse Illuminate\\Http\\Request;\n\nrequire __DIR__.'/../vendor/autoload.php';\n";
    it.each([
        ["Laravel", { artisan: "", "composer.json": "{}", "public/index.php": LARAVEL }, ["public/index.php"], "public"],
        ["Laravel", { artisan: "", "composer.json": "{}", "public/index.php": LARAVEL, "index.php": "<?php\nrequire_once __DIR__.'/public/index.php';\n" }, ["public/index.php"], "public"],
        ["Symfony", { "bin/console": "", "composer.json": "{}", "public/index.php": "<?php\nrequire_once dirname(__DIR__).'/vendor/autoload_runtime.php';\n" }, ["public/index.php"], "public"],
        ["CakePHP", { "bin/cake": "", "composer.json": "{}", "index.php": "<?php\nrequire 'webroot' . DIRECTORY_SEPARATOR . 'index.php';\n", "webroot/index.php": "<?php\nrequire dirname(__DIR__) . '/vendor/autoload.php';\n" }, ["webroot/index.php"], "webroot"],
        ["Magento", { "bin/magento": "", "composer.json": "{}", "pub/index.php": "<?php\nrequire __DIR__ . '/../app/bootstrap.php';\n" }, ["pub/index.php"], "pub"],
        ["Drupal", { "composer.json": "{}", "web/index.php": "<?php\n$autoloader = require_once 'autoload.php';\n", "web/core/lib/Drupal.php": "" }, ["web/index.php"], "web"],
        ["PHP", { "htdocs/index.php": "<?php\nrequire '../src/start.php';\n", "src/start.php": "", "htdocs/.htaccess": "FallbackResource /index.php\n" }, ["htdocs/index.php"], "htdocs"],
    ])("is known as %s, and the plugin lies where nobody can ask for it", (system, files, places, seen) => {
        expect(phpIn(website(files as unknown as Record<string, string>))).toEqual({ system, seen, places, folder: "cantic-maze", isThere: false });
    });

    it("has the back office of its own shop, and not that of another one in a folder below", () => {
        const shop = (folder: string, office: string, more = "") => ({ [`${folder}config.php`]: `<?php\ndefine('DIR_APPLICATION', '/var/www/${folder}catalog/');\n`, [`${folder}${office}/config.php`]: `<?php\n${more}define('DIR_APPLICATION', '/var/www/${folder}${office}/');\ndefine('DIR_CATALOG', '/var/www/${folder}catalog/');\n`, [`${folder}catalog/controller/x.php`]: "", [`${folder}system/startup.php`]: "", [`${folder}index.php`]: "<?php\n" });
        const CATALOG = "define('HTTP_CATALOG', 'https://shop.example/');\n";
        for (const more of ["", CATALOG]) {
            expect(phpIn(website({ ...shop("", "my-office", more), ...shop("shopb.example/", "admin", more), "tools/config.php": "<?php\ndefine('DIR_APPLICATION', 'x');\n" })), more).toMatchObject({ system: "OpenCart", places: ["config.php", "my-office/config.php"] });
        }
        // In one that nobody has set up yet these files are empty.
        expect(phpIn(website({ ...shop("", "admin"), "config.php": "", "admin/config.php": "" }))).toMatchObject({ system: "PHP", places: ["index.php"] });
    });

    it("has the plugin among its own files where they may be all that is put live, or where nobody can say which of two pages visitors get", () => {
        expect(phpIn(website({ "public/index.php": "<?php\necho 'page';\n", "README.md": "" }))).toMatchObject({ places: ["public/index.php"], folder: expect.stringMatching(/^public\/cantic-maze-[0-9a-f]{12}$/) });
        expect(phpIn(website({ "index.php": "<?php\necho 'page';\n", "www/index.php": "<?php\necho 'other';\n" }))).toMatchObject({ places: ["www/index.php", "index.php"], folder: expect.stringMatching(/^cantic-maze-[0-9a-f]{12}$/) });
    });

    it("has it there as well where the web server may answer by itself for what is not there, and has to be able to ask the plugin", () => {
        const folder = expect.stringMatching(/^public\/cantic-maze-[0-9a-f]{12}$/) as string;
        expect(phpIn(website({ "composer.json": "{}", "public/index.php": "<?php\nrequire '../vendor/autoload.php';\n" }))).toMatchObject({ places: ["public/index.php"], folder });
        // Moodle's settings lie above what visitors see.
        expect(phpIn(website({ "config.php": "<?php\n", "public/index.php": "<?php\nrequire_once('../config.php');\n", "public/lib/moodlelib.php": "" }))).toMatchObject({ system: "Moodle", places: ["config.php"], seen: "public", folder });
    });

    it("keeps the folder that the plugin lies in already, whoever put it there", () => {
        expect(phpIn(website({ "index.php": "<?php\n", "cantic-maze-0123456789ab/standalone.php": "" }))).toMatchObject({ folder: "cantic-maze-0123456789ab", isThere: true });
        expect(phpIn(website({ artisan: "", "public/index.php": LARAVEL, "public/cantic-maze-0123456789ab/standalone.php": "" }))).toMatchObject({ folder: "public/cantic-maze-0123456789ab", isThere: true });
        expect(phpIn(website({ "index.php": "<?php\n", "cantic-maze/standalone.php": "" }))).toMatchObject({ folder: "cantic-maze", isThere: true });
        // Whoever put it in by hand may have it anywhere.
        expect(phpIn(website({ "index.php": "<?php\nrequire __DIR__ . '/lib/cantic-maze/standalone.php';\n", "lib/cantic-maze/standalone.php": "" }))).toMatchObject({ folder: "lib/cantic-maze", isThere: true });
        // There is no first page yet where Composer still has to make it.
        expect(phpIn(website({ "composer.json": "{}", "cantic-maze/standalone.php": "" }))).toMatchObject({ places: [], folder: "cantic-maze", isThere: true });
        expect(phpIn(website({ "cantic-maze/standalone.php": "" }))).toMatchObject({ places: [], isThere: true });
        // Somebody's own folder that is only called like it.
        expect(phpIn(website({ "index.php": "<?php\n", "cantic-maze-notes/standalone.php": "", "cantic-maze/readme.txt": "" }))).toMatchObject({ isThere: false });
    });

    it("may have no first page that everything goes through, and is none without anything of PHP", () => {
        expect(phpIn(website({ "composer.json": "{}", "src/a.php": "" }))).toMatchObject({ system: "PHP", places: [] });
        expect(phpIn(website({ "index.html": "", "about.php": "" }))).toBeNull();
        expect(phpIn(website({}))).toBeNull();
        // What lies above the folder is not this website's to change.
        const above = website({ "config.php": "<?php\n", "public/index.php": "", "public/lib/moodlelib.php": "" });
        expect(phpIn(path.join(above, "public"))).toMatchObject({ system: "Moodle", places: [] });
    });

    it("tells a WordPress apart, also one in a folder of its repository", () => {
        expect(isWordPress(website({ "wp-config.php": "" }))).toBe(true);
        expect(isWordPress(website({ "composer.json": "{}", "web/wp-config.php": "", "web/index.php": "<?php\n" }))).toBe(true);
        expect(isWordPress(website({ "index.php": "<?php\nrequire __DIR__ . '/wp/wp-blog-header.php';\n" }))).toBe(true);
        expect(isWordPress(website({ "index.php": "<?php\n" }))).toBe(false);
    });

    it("goes on in the folder above, where it was set up there", () => {
        const LINE = "<?php\n@include __DIR__ . '/../cantic-maze/standalone.php';\n";
        const above = (files: Record<string, string>, folder: string) => {
            const dir = website(files);
            return [setUpAbove(path.join(dir, folder)), dir] as const;
        };
        const [up, dir] = above({ artisan: "", "composer.json": "{}", "public/index.php": LINE, "cantic-maze/standalone.php": "" }, "public");
        expect(up).toBe(dir + path.sep);
        expect(setUpAbove(dir)).toBeNull();
        // Not where the plugin is gone, where it never was, nor where a website of its own only shares it with the one above.
        expect(above({ artisan: "", "composer.json": "{}", "public/index.php": LINE }, "public")[0]).toBeNull();
        expect(above({ artisan: "", "composer.json": "{}", "public/index.php": LARAVEL, "cantic-maze/standalone.php": "" }, "public")[0]).toBeNull();
        expect(above({ "index.php": "<?php\n", "blog/index.php": LINE, "cantic-maze/standalone.php": "" }, "blog")[0]).toBeNull();
        expect(above({ "index.php": "<?php\n", "about.txt": "" }, ".")[0]).toBeNull();
    });

    it("may be a folder for tools, with the websites below it", () => {
        const files = { "composer.json": '{"require-dev":{"laravel/pint":"^1"}}', "backend/artisan": "", "backend/public/index.php": LARAVEL, "docs/readme.md": "" };
        expect([phpIn(website(files))?.places, phpBelow(website(files))]).toEqual([[], ["backend"]]);
    });

    it("may have the line in any first page there is", () => {
        expect(everyPlace({ system: "Joomla", seen: "", places: ["defines.php"], folder: "x", isThere: true })).toEqual(expect.arrayContaining(["defines.php", "index.php", "public/index.php", "web/index.php"]));
    });
});

describe("what a website's folder says of how it is made and run", () => {
    const COPIED = "COPY . /app";
    it.each([
        ["the folder comes along before Composer runs", `FROM php\n${COPIED}\nRUN composer install --no-dev\n`, false, undefined],
        ["Composer runs first, as most have it", `FROM php\nCOPY composer.* ./\nRUN composer install --no-dev\n${COPIED}\n`, false, true],
        ["the same, and the page is in the repository", `FROM php\nCOPY composer.* ./\nRUN composer install --no-dev\n${COPIED}\n`, true, undefined],
        ["the page is in the repository, and Composer writes over it", `FROM php\n${COPIED}\nRUN composer install --no-scripts\n`, true, false],
        ["the line is put back after that", `FROM php\nCOPY composer.* ./\nRUN composer install\n${COPIED}\nRUN php cantic-maze/again.php web\n`, false, undefined],
        ["or by Composer itself", `FROM php\nCOPY composer.* ./\nRUN composer install --no-scripts\n${COPIED}\nRUN composer dump-autoload && composer run-script post-install-cmd\n`, false, undefined],
        ["but not before the folder is there", `FROM php\nCOPY composer.* ./\nRUN composer install --no-scripts && composer run-script post-install-cmd\n${COPIED}\n`, false, false],
        ["the folder is named, and comes first", "FROM php\nCOPY composer.json cantic-maze ./\nRUN composer install\nCOPY web web\n", false, undefined],
        ["it was only there in another stage", `FROM node AS assets\n${COPIED}\nRUN npm run build\nFROM php:8.3-fpm\nCOPY composer.* ./\nRUN composer install\n${COPIED}\nCOPY --from=assets /app/dist /app/dist\n`, false, true],
        ["a stage goes on from one that has it", `FROM --platform=linux/amd64 php AS base\n${COPIED}\nFROM base\nRUN composer install\n`, false, undefined],
        ["it is brought along from one that has it", `FROM composer AS made\n${COPIED}\nRUN composer install --no-scripts\nFROM php\nCOPY --from=made /app /app\nRUN php cantic-maze/again.php web\n`, false, undefined],
        ["Composer is only what is installed", `FROM php\nRUN apt-get install -y composer git\n${COPIED}\n`, false, undefined],
        ["Composer is only updated itself", `FROM php\nRUN composer self-update\n${COPIED}\n`, false, undefined],
    ])("knows whether the line is there once a container is made: %s", (_what, dockerfile, isInRepository, isTooEarly) => {
        expect(installsWithoutLine(website({ Dockerfile: dockerfile }), "cantic-maze", "web/index.php", isInRepository)).toEqual(isTooEarly === undefined ? undefined : { file: "Dockerfile", isTooEarly });
    });

    it("looks for that in whatever else starts it as well", () => {
        expect(installsWithoutLine(website({ "nixpacks.toml": '[phases.install]\ncmds = ["composer install --no-dev --no-scripts"]\n' }), "cantic-maze", "web/index.php", false)).toEqual({ file: "nixpacks.toml", isTooEarly: false });
        expect(installsWithoutLine(website({ "nixpacks.toml": '[phases.install]\ncmds = ["composer install --no-dev"]\n' }), "cantic-maze", "web/index.php", false)).toBeUndefined();
    });

    it("knows the hosts where many copies of a website run", () => {
        expect(copiesAt(website({ "vercel.json": "{}" }))).toBe("Vercel");
        expect(copiesAt(website({ "composer.json": '{"require":{"bref/bref":"^2"}}' }))).toBe("AWS Lambda");
        expect(copiesAt(website({ "composer.json": '{"require":{"php":"^8.2"}}', "netlify.toml": "" }))).toBeUndefined();
    });

    it.each([
        ["Laravel's", "RewriteEngine On\nRewriteCond %{REQUEST_FILENAME} !-f\nRewriteRule ^ index.php [L]\n"],
        ["a WordPress's or Joomla's", "RewriteRule .* index.php [L]\n"],
        ["PrestaShop's", "RewriteRule ^.*$ %{ENV:REWRITEBASE}index.php [NC,L]\n"],
        ["OpenCart's", "RewriteRule ^([^?]*) index.php?_route_=$1 [L,QSA]\n"],
        ["CodeIgniter's", "RewriteRule ^([\\s\\S]*)$ index.php/$1 [L,NC,QSA]\n"],
        ["one of an older kind", "    RewriteRule ^(.+)$ /index.php?url=$1 [QSA,L]\n"],
        ["one for all but files", "RewriteRule !\\.(js|css|png)$ index.php\n"],
        ["one in a single line", "FallbackResource /index.php\n"],
        ["the website's first page", "ErrorDocument 404 /index.php\n"],
        ["a page that hands them on", "ErrorDocument 404 /missing.php\n"],
        ["what the uploaded file put in", "\n# Cantic Maze. It sees first.\nErrorDocument 404 /cantic-maze-0123456789ab/missing.php\n"],
    ])("hears of what is not there where Apache is told so: %s", (_what, htaccess) => {
        const hears = (files: Record<string, string>) => {
            const dir = website({ "index.php": "<?php\n", ...files });
            return hearsOfMissing(dir, phpIn(dir)!);
        };
        expect(hears({ ".htaccess": htaccess })).toBe(true);
        expect(hears({ ".htaccess": htaccess.replaceAll(/^(?=.)/gm, "# ") })).toBe(false);
    });

    it("hears of it by what else is in the folder, and does not where nothing says so", () => {
        const hears = (files: Record<string, string>) => {
            const dir = website({ "index.php": "<?php\n", ...files });
            return hearsOfMissing(dir, phpIn(dir)!);
        };
        expect(hears({})).toBe(false);
        for (const files of [
            { "nginx.conf": "location / {\n    try_files $uri $uri/ =404;\n}\nlocation ~ \\.php$ {\n    try_files $uri =404;\n    error_page 500 /500.php;\n    fastcgi_pass php:9000;\n}\n" },
            // Addresses without .php at their end are nothing but that.
            { "nginx.conf": "    try_files $uri $uri.php =404;\n" },
            { "nginx.conf": "    try_files $uri $uri/ $uri.php?$args;\n" },
            { ".htaccess": "RewriteCond %{REQUEST_FILENAME}\\.php -f\nRewriteRule ^(.*)$ $1.php [NC,L]\n" },
            { ".htaccess": "RewriteCond %{DOCUMENT_ROOT}/$1.php -f\nRewriteRule ^(.*)$ /$1.php [L]\n" },
            { ".htaccess": "RewriteCond %{REQUEST_FILENAME}.php -f\nRewriteRule ^ %{REQUEST_URI}.php [L]\n" },
            // This page does not load the plugin, and nginx says "not found" for the other one whatever that answers.
            { "nginx.conf": "    error_page 404 = /404.php;\n" },
            { "nginx.conf": "    error_page 404 /index.php;\n" },
            { "nginx.conf": "    error_page 404 =404 /index.php;\n" },
            // On somebody's own computer.
            { Makefile: "serve:\n\tphp -S localhost:8000\n" },
            { "package.json": '{ "scripts": { "dev": "php -S 127.0.0.1:8000" } }' },
            { "docker-compose.yml": "services:\n  web:\n    image: trafex/php-nginx\n" },
            { "Dockerfile.dev": "FROM dunglas/frankenphp\n" },
            { "docker/local/nginx.conf": "    try_files $uri $uri/ /index.php?$args;\n" },
        ] as Record<string, string>[]) {
            expect(hears(files), JSON.stringify(files)).toBe(false);
        }
        expect(hears({ ".htaccess": "Options -Indexes\nErrorDocument 404 /404.html\nRewriteRule ^shop/([0-9]+)$ index.php?id=$1\nRewriteRule ^(.*)$ https://www.shop.example/$1 [R=301,L]\n", Dockerfile: "FROM php:8.3-apache\nCOPY . /var/www/html\n" })).toBe(false);
        for (const files of [
            { "docker/nginx/site.conf": "server {\n    location / {\n        try_files $uri $uri/ /index.php?$args;\n    }\n}\n" },
            { "nginx.conf.template": "    error_page 404 = /cantic-maze/missing.php;\n" },
            { "nginx.conf": "    error_page 403 404 =200 /index.php;\n" },
            { Caddyfile: "shop.example {\n    php_fastcgi php:9000\n}\n" },
            { ".platform.app.yaml": 'web:\n  locations:\n    "/":\n      passthru: "/index.php"\n' },
            { Dockerfile: "FROM dunglas/frankenphp\n" },
            { Dockerfile: "FROM serversideup/php:8.3-fpm-nginx\n" },
            { Procfile: "web: php -S 0.0.0.0:$PORT\n" },
            { Dockerfile: 'FROM php:8.4-cli\nCMD ["php", "-S", "0.0.0.0:8080", "-t", "/app"]\n' },
            { "railway.toml": 'startCommand = "php -S $HOST:$PORT"\n' },
            { "composer.json": '{"require":{"typo3/cms-core":"^13"}}' },
            { "includes/bootstrap.inc": "", "sites/default/settings.php": "<?php\n" },
        ] as Record<string, string>[]) {
            expect(hears(files), JSON.stringify(files)).toBe(true);
        }
        // What it is worked on with says nothing of where it runs.
        expect(hears({ ".ddev/nginx_full/nginx-site.conf": "try_files $uri $uri/ /index.php?$query_string;" })).toBe(false);
    });

    it("has a page of its own for what is not there", () => {
        const said = (htaccess: string, more: Record<string, string> = {}) => {
            const dir = website({ ".htaccess": htaccess, ...more });
            return [saidOfMissing(dir, ""), pageForMissing(dir, "")];
        };
        expect(said("ErrorDocument 404 /old.html\nErrorDocument 404 /errors/none.html\n")).toEqual(["/errors/none.html", undefined]);
        expect(said("  ErrorDocument  404  /404.php?from=here  \n", { "404.php": "<?php\n" })).toEqual(["/404.php?from=here", "404.php"]);
        expect(said("ErrorDocument 404 /404.php\n")).toEqual(["/404.php", undefined]);
        expect(said("ErrorDocument 404 /../404.php\n")).toEqual(["/../404.php", undefined]);
        expect(said("ErrorDocument 404 /a.html\nErrorDocument 404 default\n")).toEqual([undefined, undefined]);
        expect(said("ErrorDocument 500 /500.html\nErrorDocument 404   \n")).toEqual([undefined, undefined]);
        // Ours is none of its own.
        expect(said(`ErrorDocument 404 /a.html\n\n${linesForMissing("/cantic-maze/missing.php").join("\n")}\n`)).toEqual(["/a.html", undefined]);
        // Or one that nginx names, or that many hosts look for by themselves.
        const nginx = (line: string) => ({ "docker/site.conf": `server {\n    ${line}\n}\n`, "errors/none.html": "none", "404.php": "<?php\n" });
        expect(said("Options -Indexes\n", nginx("error_page 500 502 /50x.html;\n    error_page 404 /errors/none.html;"))).toEqual(["/errors/none.html", undefined]);
        expect(said("", nginx("error_page 404 /errors/gone.html;"))).toEqual([undefined, undefined]);
        expect(said("", nginx("# error_page 404 /errors/none.html;"))).toEqual([undefined, undefined]);
        expect(said("", nginx("error_page 404 = /404.php;"))).toEqual(["/404.php", "404.php"]);
        expect(said("", nginx("error_page 403 404 =200 /404.php?from=nginx;"))).toEqual(["/404.php?from=nginx", "404.php"]);
        // Without the "=" nginx says "not found" whatever that page answers. So the line in it would not do.
        expect(said("", nginx("error_page 404 /404.php;"))).toEqual(["/404.php", undefined]);
        expect(said("", nginx("error_page 404 =404 /404.php;"))).toEqual(["/404.php", undefined]);
        expect(said("", nginx("error_page 500 /404.php;"))).toEqual([undefined, undefined]);
        expect(said("", nginx("error_page 404 = /gone.php;"))).toEqual([undefined, undefined]);
        expect(said("", nginx("error_page 404 = /cantic-maze-0123456789ab/missing.php;"))).toEqual([undefined, undefined]);
        expect(said("", { ...nginx("error_page 404 = /missing.php;"), "missing.php": "<?php require '../cantic-maze/missing.php';\n" })).toEqual([undefined, undefined]);
        // What .htaccess says goes before it.
        expect(said("ErrorDocument 404 default\n", nginx("error_page 404 = /404.php;"))).toEqual([undefined, undefined]);
        expect(said("", { "404.html": "none" })).toEqual(["/404.html", undefined]);
        expect(said("", { "404.html": "none", "404.shtml": "none" })).toEqual(["/404.shtml", undefined]);
        expect(said("ErrorDocument 404 default\n", { "404.html": "none" })).toEqual([undefined, undefined]);
        expect(notFoundFile("/it's.html")).toMatch(/\nreturn \['said' => '\/it\\'s\.html', 'page' => null\];\n$/);
    });

    it("may have its first page in another place, from where the line leads nowhere", () => {
        const dir = website({ "index.php": "<?php\n", "web/core/files/index.php": "<?php\n", "elsewhere/index.php": "<?php\n", "deep/er/index.php": "<?php\n" });
        fs.symlinkSync("core/files/index.php", path.join(dir, "web/index.php"));
        fs.symlinkSync("elsewhere", path.join(dir, "public"));
        fs.symlinkSync("deep/er", path.join(dir, "www"));
        fs.symlinkSync("nowhere.php", path.join(dir, "gone.php"));
        const [there] = [fs.realpathSync(dir)];
        expect(linkedTo(dir, "index.php", "cantic-maze")).toBeUndefined();
        expect(linkedTo(dir, "defines.php", "cantic-maze")).toBeUndefined();
        expect(linkedTo(dir, "web/index.php", "cantic-maze")).toBe("core/files/index.php");
        expect(linkedTo(dir, "gone.php", "cantic-maze")).toBe("nowhere.php");
        // A folder that is only called something else is as good as any, as long as the way from there is the same.
        expect(linkedTo(dir, "public/index.php", "cantic-maze")).toBeUndefined();
        expect(linkedTo(dir, "www/index.php", "cantic-maze")).toBe(path.join(there, "deep/er"));
        expect(linkedTo(dir, "www/index.php", "www/cantic-maze-0123456789ab")).toBeUndefined();
    });
});

describe("what else of a website's own names the plugin's folder", () => {
    const FOLDERS = ["cantic-maze-0123456789ab"];
    const OURS = linesForMissing("/cantic-maze-0123456789ab/missing.php");

    it("is found wherever the website reads it, or is made with it, and nowhere else", () => {
        const NAMES = "x cantic-maze x";
        const files = [".user.ini", "Dockerfile", "app/start.php", "deploy/site.conf", "docker-compose.yml", "public/.htaccess"];
        const others = ["readme.md", "vendor/a/b.php", "node_modules/a/b.php", "cantic-maze/own.php", "blog/index.php", "blog/cantic-maze/standalone.php", ".git/config.php", "notes.txt"];
        const dir = website({ ...Object.fromEntries([...files, ...others].map((name) => [name, NAMES])), "vendor/autoload.php": "", "composer.json": "{}" });
        expect(filesNaming(dir, ["cantic-maze"]).sort()).toEqual(files);
        // A folder called so may be somebody's own as well.
        expect(filesNaming(website({ "vendor/start.php": NAMES }), [])).toEqual(["vendor/start.php"]);
    });

    it.each([
        ["app/start.php", "<?php\nrequire_once ROOT . '/cantic-maze-0123456789ab/standalone.php';\n", 2, true],
        ["index.php", "<?php @include 'cantic-maze-0123456789ab/a.php'; require 'cantic-maze-0123456789ab/standalone.php';\n", 1, true],
        [".user.ini", "auto_prepend_file = /home/x/cantic-maze-0123456789ab/standalone.php\n", 1, true],
        ["public/.htaccess", '# ours\nphp_value auto_prepend_file "/home/x/cantic-maze-0123456789ab/standalone.php"\n', 2, true],
        ["Dockerfile", "FROM php\nCOPY cantic-maze-0123456789ab /app/cantic-maze-0123456789ab\n", 2, false],
        [".github/workflows/deploy.yml", "steps:\n  - run: rsync -a cantic-maze-0123456789ab/ web@host:/app\n", 2, false],
    ])("is told with its line: %s", (file, text, line, isLive) => {
        expect(namedIn(file, text, FOLDERS)).toEqual([{ file, line, said: text.split("\n")[line - 1].trim(), isLive }]);
        // Where the folder is gone already, it is known by what it is called.
        expect(namedIn(file, text, [])).toHaveLength(1);
    });

    it.each([
        ["a remark", "// require __DIR__ . '/cantic-maze-0123456789ab/standalone.php';\n * cantic-maze-0123456789ab\n; cantic-maze-0123456789ab\n# cantic-maze-0123456789ab"],
        ["what PHP passes over once it is gone", "@include '/home/x/cantic-maze-0123456789ab/standalone.php'; echo 1;\n    \"@php -r \\\"@include './cantic-maze-0123456789ab/again.php';\\\" web\""],
        ["another folder", "require 'cantic-maze/standalone.php'; require 'my-cantic-maze-0123456789ab/a.php'; require 'cantic-maze-0123456789abc/a.php';"],
    ])("is nothing to speak of: %s", (_what, text) => {
        expect(namedIn("index.php", text, FOLDERS)).toEqual([]);
    });

    it("is not our address on the internet either", () => {
        expect(namedIn("Dockerfile", "RUN curl https://github.com/vzdr/cantic-maze/x https://maze.example/cantic-maze.zip\n", [])).toEqual([]);
    });

    it.each([
        ["behind the owner's own", "Options -Indexes\n", `\n${OURS.join("\n")}\n`],
        ["in a condition", "ErrorDocument 404 /a.html\n", `\n${OURS[0]}\n<If "-f '%{DOCUMENT_ROOT}/x'">\n${OURS[1]}\n</If>\n`],
        ["in a condition, with the line ends of Windows", "Options -Indexes\r\n", `\r\n${OURS[0]}\r\n<If "-f '%{DOCUMENT_ROOT}/x'">\r\n${OURS[1]}\r\n</If>\r\n`],
        ["in a condition, moved in", "Options -Indexes\n", `  ${OURS[0]}\n  <If "x">\n    ${OURS[1]}\n  </If>`],
        ["alone", "", `\n${OURS.join("\n")}\n`],
        ["by hand, from what the installer said", "Options -Indexes\n", `       ${OURS[0]}\n       ${OURS[1]}`],
    ])("goes out of .htaccess to the letter: %s", (_what, own, ours) => {
        expect(withoutOurs(".htaccess", own + ours)).toBe(own);
        expect(withoutOurs("public/.htaccess", own + ours)).toBe(own);
    });

    it("leaves two lines of the owner's two, and what is not ours as it is", () => {
        expect(withoutOurs(".htaccess", `A On\n${OURS.join("\n")}\nB On\n`)).toBe("A On\nB On\n");
        expect(withoutOurs(".htaccess", `${OURS.join("\n")}\nB On\n`)).toBe("B On\n");
        expect(withoutOurs(".htaccess", `A On\r\n${OURS.join("\r\n")}\r\nB On\r\n`)).toBe("A On\r\nB On\r\n");
        // The last line keeps its end, and gets one where it had none: whoever adds something there gets a line of its own.
        expect(withoutOurs(".htaccess", `A On\n${OURS.join("\n")}\n`)).toBe("A On\n");
        for (const own of ["ErrorDocument 404 /missing.php\n", `# Our own words.\n${OURS[1]}\n`]) {
            expect(withoutOurs(".htaccess", own)).toBe(own);
        }
        expect(withoutOurs("Dockerfile", `${LINE_BY_HAND}\n`)).toBe(`${LINE_BY_HAND}\n`);
    });

    it("never leaves half of a condition: Apache would answer every page with an error", () => {
        // The one around our lines is the owner's.
        expect(withoutOurs(".htaccess", `<If "theirs">\n${OURS.join("\n")}\n</If>\nB On\n`)).toBe('<If "theirs">\n</If>\nB On\n');
        // With a line of the owner's in it ours stays as it is, and is named as what has to go first.
        const mixed = `A On\n${OURS[0]}\n<If "x">\n${OURS[1]}\nHeader set X y\n</If>\n`;
        expect(withoutOurs(".htaccess", mixed)).toBe(mixed);
        expect(namedIn(".htaccess", mixed, [])).toEqual([{ file: ".htaccess", line: 4, said: OURS[1], isLive: true }]);
    });
});

describe("the plugin's files", () => {
    const FILES = { "standalone.php": "<?php // one\n", "lib/Maze.php": "<?php // two\n", "cantic-maze.php": "<?php // for WordPress\n", "lib/WordPress.php": "<?php\n", "rules.json": "{}" };

    it("come out of a zip as they were", () => {
        const files = { "a.php": "<?php echo 'à';\n", "empty.txt": "", "deep/er/b.json": JSON.stringify({ a: "b".repeat(5_000) }) };
        expect(Object.fromEntries([...unzipped(zipOf(files))].map(([name, bytes]) => [name, bytes.toString()]))).toEqual(files);
    });

    it("are taken with our signature, and without what is only for a WordPress", async () => {
        const { signedWith, answer } = await handedOut(FILES);
        const { version, files } = await pluginFrom((async (url: string) => answer(url)) as typeof fetch, "https://maze.example.com", signedWith);
        expect(version).toBe("0.16.0");
        expect([...files.keys()].sort()).toEqual(["lib/Maze.php", "rules.json", "standalone.php"]);
        // The one file that is uploaded leaves out the same.
        const list = /foreach \(array\(((?:'[^']+'(?:, )?)+)\) as \$name\) \{\s*unlink\(/.exec(ofPhp("setup/cantic-maze-setup.php"))?.[1] ?? "";
        expect(FOR_WORDPRESS).toEqual(list.split(", ").map((name) => name.slice(1, -1)));
    });

    it("are not taken without it, whoever hands them out", async () => {
        const { answer } = await handedOut(FILES);
        const { signedWith } = await handedOut(FILES);
        const from = (reply: (url: string) => Response, key?: string) => pluginFrom((async (url: string) => reply(url)) as typeof fetch, "https://maze.example.com", key);
        await expect(from(answer, signedWith)).rejects.toThrow("does not have our signature, so it was not used");
        await expect(from(answer)).rejects.toThrow("does not have our signature");
        await expect(from(() => new Response("", { status: 503 }))).rejects.toThrow("could not be had from https://maze.example.com");
        await expect(pluginFrom((() => Promise.reject(new Error("no"))) as typeof fetch, "https://maze.example.com")).rejects.toThrow("could not be had");
        const old = await handedOut(FILES, "0.15.2");
        await expect(from(old.answer, old.signedWith)).rejects.toThrow("hands out an older plugin (0.15.2)");
        const later = await handedOut(FILES, "1.0.0");
        expect((await from(later.answer, later.signedWith)).version).toBe("1.0.0");
    });

    it("take the place of an older version, and leave what its owner set", () => {
        const dir = website({ "maze/standalone.php": "old", "maze/lib/Gone.php": "old", "maze/config.php": "theirs", "maze/site-key.php": "number", "maze/not-found.php": "page", "maze/cantic-maze-0123456789abcdef01234567/own.php": "kept", "maze/notes.txt": "x" });
        putFolder(dir, "maze", new Map([["standalone.php", Buffer.from("new")], ["lib/Maze.php", Buffer.from("new")]]));
        const all = (fs.readdirSync(path.join(dir, "maze"), { recursive: true }) as string[]).filter((name) => fs.statSync(path.join(dir, "maze", name)).isFile()).sort();
        expect(all).toEqual(["cantic-maze-0123456789abcdef01234567/own.php", "config.php", "lib/Maze.php", "not-found.php", "site-key.php", "standalone.php"]);
        expect(fs.readFileSync(path.join(dir, "maze/standalone.php"), "utf8")).toBe("new");
        // Another website's number takes the place of the one that was there.
        putFolder(dir, "maze", new Map([["site-key.php", Buffer.from("other")]]));
        expect(fs.readFileSync(path.join(dir, "maze/site-key.php"), "utf8")).toBe("other");
        expect(fs.readdirSync(dir)).toEqual(["maze"]);
    });

    it("say which website this is, and nothing that is a secret", () => {
        expect(siteKeyFile("cs_0123", "https://shop.example", "")).toMatch(/\nreturn \['site' => 'https:\/\/shop\.example', 'key' => 'cs_0123'\];\n$/);
        expect(siteKeyFile("cs_alone", "", "https://it's.example\\")).toMatch(/\nreturn \['key' => 'cs_alone', 'endpoint' => 'https:\/\/it\\'s\.example\\\\'\];\n$/);
    });

    it("has the same words as the file that is uploaded, for a file that it had to make, for .htaccess, and for what keeps visitors out", () => {
        expect(ofPhp("cantic-maze/lib/Setup.php")).toContain(JSON.stringify(MADE));
        const parts = [...ofPhp("cantic-maze/lib/Setup.php").matchAll(/ FOR_MISSING\w* = ("(?:[^"\\]|\\.)*");/g)].map(([, text]) => (JSON.parse(text) as string).replaceAll(/%s(?=\/missing)|FOLDER/g, "/cantic-maze-0123456789ab"));
        expect(parts).toContain(`\n${linesForMissing("/cantic-maze-0123456789ab/missing.php").join("\n")}\n`);
        // Whichever of its ways the other one took, it goes out from here as well.
        for (const part of parts) {
            expect(withoutOurs(".htaccess", `Options -Indexes\n${part}`), part).toBe("Options -Indexes\n");
            expect(withoutOurs(".htaccess", part), part).toBe("");
        }
        expect(ofPhp("setup/cantic-maze-setup.php")).toContain(JSON.stringify(SHUT));
    });
});
