// What the installer writes into a website's code, and takes out of it again. The whole way through is in cli.test.ts.

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { codeOf } from "../src/code.js";
import { frontFile, isFrontFile, isOurNextFile, isOwnConfig, limitFor, loadingFrom, nextFile, notSeenBy, ownConfig, QUIET, renewedLayout, settingOf, siteFile, sizeIn, tunnelsFile, unwired, wasOneLineIn, wireConfig, wireExpress, wireLayout } from "../src/wiring.js";

/** What is wrong with a piece of code before anything runs, as TypeScript reads it. */
const wrongIn = (code: string, name: string) => (ts.transpileModule(code, { fileName: name, reportDiagnostics: true, compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.Preserve } }).diagnostics ?? []).map((one) => ts.flattenDiagnosticMessageText(one.messageText, " "));

const page = (body: string, head = "export default function RootLayout({ children }) {") => `${head}
  return (
    <html lang="en">
${body}
    </html>
  );
}
`;
const BODY = "      <body>\n        {children}\n      </body>";
const wire = (source: string) => wireLayout(source, "./decoy-tunnels");

describe("the layout around a website's pages", () => {
    it("gets two lines, in its own way of writing, and is as it was once they are taken out", () => {
        const layouts: [what: string, source: string, load: string, shown: string][] = [
            ["as it is made today", `import "./globals.css";\n\n${page(BODY)}`, 'import "./globals.css";\nimport { Tunnels } from "./decoy-tunnels";\n', "        {children}\n        <Tunnels />\n      </body>"],
            ["with single quotes and no semicolons", `import './globals.css'\nimport { Header } from './header'\n\n${page(BODY).replace(/;/g, "")}`, "import { Header } from './header'\nimport { Tunnels } from './decoy-tunnels'\n", "        <Tunnels />\n      </body>"],
            ["with tabs", page(BODY).replace(/^( {2})+/gm, (indent) => "\t".repeat(indent.length / 2)), 'import { Tunnels } from "./decoy-tunnels";\nexport default', "\t\t\t\t{children}\n\t\t\t\t<Tunnels />\n\t\t\t</body>"],
            ["with nothing in it but others' parts", page("      <body>\n        <Providers>\n          {children}\n        </Providers>\n      </body>"), "", "        </Providers>\n        <Tunnels />\n      </body>"],
            ["with an empty body", page("      <body>\n      </body>"), "", "      <body>\n        <Tunnels />\n      </body>"],
            ["on one line", page('      <body className="a">{children}</body>'), "", '      <body className="a">\n        {children}\n        <Tunnels />\n      </body>'],
            ["on one line, by another name", page("      <body>{props.children}</body>"), "", "      <body>\n        {props.children}\n        <Tunnels />\n      </body>"],
            // What broke a build as long as the layout had to wait for something itself.
            ["with its type written out", `import type { ReactElement, ReactNode } from "react";\n\n${page(BODY, "export default function RootLayout({ children }: { children: ReactNode }): ReactElement {")}`, "", "        <Tunnels />\n      </body>"],
            ["with the body in a function of its own", `export default function RootLayout({ children }) {\n  return <Frame>{children}</Frame>;\n}\n\n${page(BODY, "function Frame({ children }) {")}`, "", "        <Tunnels />\n      </body>"],
            ["as an arrow function", `const RootLayout = ({ children }) => (\n  <html lang="en">\n${BODY}\n  </html>\n);\n\nexport default RootLayout;\n`, "", "        <Tunnels />\n      </body>"],
            ["with an older one noted above it", `/*\n${page(BODY)}*/\n// </body>\n${page(BODY)}`, "", "        <Tunnels />\n      </body>"],
            ["kept as a whole", `"use cache";\n\n${page(BODY, "export default async function RootLayout({ children }) {")}`, '"use cache";\nimport { Tunnels } from "./decoy-tunnels";\n\nexport default async', "        <Tunnels />\n      </body>"],
            ["with imports over several lines", `import {\n  ClerkProvider,\n  SignInButton,\n} from "@clerk/nextjs";\n\n${page(BODY)}`, '} from "@clerk/nextjs";\nimport { Tunnels } from "./decoy-tunnels";\n', "        <Tunnels />\n      </body>"],
        ];
        for (const [what, source, load, shown] of layouts) {
            expect(wrongIn(source, "layout.tsx"), what).toEqual([]);
            const wired = wire(source);
            expect(wrongIn(wired?.text ?? "", "layout.tsx"), what).toEqual([]);
            expect(wired?.text, what).toContain(load);
            expect(wired?.text, what).toContain(shown);
            expect(wired?.wasOneLine, what).toBe(what.startsWith("on one line"));
            expect(unwired(wired?.text ?? "", wired?.wasOneLine), what).toBe(source);
        }
    });

    it.each([
        ["runs in the browser", `"use client";\n${page(BODY)}`],
        ["has no body", page("      <Shell>{children}</Shell>")],
        ["ends its body on a line with something else", page("      <body>\n        {children}</body>")],
        ["has more than the pages in a one-line body", page("      <body><Header />{children}</body>")],
        ["has two bodies", page(`${BODY}\n${BODY}`)],
        ["has something of its own by that name", `import { Tunnels } from "./metro";\n${page(BODY)}`],
    ])("is left alone when it %s", (_why, source) => {
        expect(wire(source)).toBeNull();
    });

    it("is freed of the plugin however a formatter laid that out", () => {
        const source = `import "./globals.css";\n\n${page(BODY)}`;
        const wired = wire(source)?.text ?? "";
        expect(unwired(wired.replace('import { Tunnels } from "./decoy-tunnels";', "import { Tunnels } from './decoy-tunnels'"))).toBe(source);
        expect(unwired(wired.replace("<Tunnels />", "<Tunnels/>"))).toBe(source);
        // In another place of the website's, too.
        expect(unwired('import { Tunnels } from "../app/decoy-tunnels";\n\nexport const Footer = () => <footer>Shop<Tunnels /></footer>;\n')).toBe("\nexport const Footer = () => <footer>Shop</footer>;\n");
        // What somebody has made a part of something of their own stays whole, with the line that loads it. The others go.
        for (const theirs of ["{process.env.SHOP ? <Tunnels /> : null}", "{live && <Tunnels />}", "{[1].map(() => <Tunnels />)}", "<Suspense fallback={<Tunnels />}>x</Suspense>"]) {
            const layout = `import { Tunnels } from "./decoy-tunnels";\n${page(`      <body>\n        {children}\n        ${theirs}\n      </body>`)}`;
            expect(unwired(layout), theirs).toBe(layout);
            expect(unwired(layout.replace("{children}\n", "{children}\n        <Tunnels />\n")), theirs).toBe(layout);
        }
        // Nothing that is somebody else's by the same name.
        const metro = `import { Tunnels } from "./metro";\n${page(BODY.replace("{children}", "<Tunnels />"))}`;
        expect(unwired(`${metro}// decoy-tunnels\n`)).toBe(`${metro}// decoy-tunnels\n`);
    });

    it("is freed as well of what stood in it up to version 0.8.0, as far as nothing else goes by it", () => {
        const line = "<div hidden dangerouslySetInnerHTML={{ __html: await tunnels() }} />";
        const load = 'import { tunnels } from "@cantic/decoy/next";\n';
        const before = `${load}${page(BODY.replace("{children}\n", `{children}\n        ${line}\n`), "export default async function RootLayout({ children }) {")}`;
        expect(unwired(before)).toBe(page(BODY));
        const formatted = before.replace(line, "<div\n          hidden\n          dangerouslySetInnerHTML={{ __html: await tunnels() }}\n        />");
        expect(unwired(formatted)).toBe(page(BODY));
        // It opened a body that stood on one line by a step of four.
        const opened = `${load}${page(`      <body className="a">\n          {children}\n          ${line}\n      </body>`, "export default async function RootLayout({ children }) {")}`;
        expect(unwired(opened)).toBe(page('      <body className="a">{children}</body>'));
        // A layout that says itself that it waits goes on doing so: without that its type would be wrong.
        const says = "export default async function RootLayout({ children }: { children: React.ReactNode }): Promise<React.ReactElement> {";
        expect(unwired(`${load}${page(BODY.replace("{children}\n", `{children}\n        ${line}\n`), says)}`)).toBe(page(BODY, says));
        // Somebody has made something else of it: then it stays, with the line that loads it.
        const theirs = `${load}export default async function RootLayout({ children }) {\n  const hidden = await tunnels();\n  return <body dangerouslySetInnerHTML={{ __html: hidden }} />;\n}\n`;
        expect(unwired(theirs)).toBe(theirs);
        // The function at the end of a layout, as it was written and as Prettier writes it.
        const part = `/** Cantic Decoy: ways into the maze, for whoever reads the source of a page. */\nasync function Tunnels() {\n    "use cache";\n    cacheLife({ stale: 4294967294, revalidate: 4294967294, expire: 4294967294 }); // How your pages are cached stays as it was.\n    return ${line};\n}\n`;
        const pretty = part.replace(/^ {4}/gm, "  ").replace("{ stale: 4294967294, revalidate: 4294967294, expire: 4294967294 })", "{\n    stale: 4294967294,\n    revalidate: 4294967294,\n    expire: 4294967294,\n  })").replace(`return ${line};`, `return (\n    ${line}\n  );`);
        const loads = `${load}import { cacheLife } from "next/cache";\n`;
        for (const one of [part, pretty, part.replace("stale: 4294967294, revalidate: 4294967294, expire: 4294967294 }); // How your pages are cached stays as it was.", 'X"').replace('cacheLife({ X"', 'cacheLife("hours");')]) {
            const layout = `${loads}${page(BODY.replace("{children}\n", "{children}\n        <Tunnels />\n"))}\n${one}`;
            expect(wrongIn(layout, "layout.tsx")).toEqual([]);
            expect(unwired(layout), one).toBe(page(BODY));
        }
        // What it had of every page made anew each hour is put right in any of these forms, and nothing else is touched.
        for (const one of [part, pretty]) {
            const hourly = `${loads}${page(BODY)}\n${one.replace(/cacheLife\(\{[^]*?\}\);(?: \/\/.*)?/, 'cacheLife("hours");')}`;
            expect(hourly).toContain('cacheLife("hours");');
            expect(renewedLayout(hourly)).toBe(`${loads}${page(BODY)}\n${one.replace(/cacheLife\(\{[^]*?\}\);(?: \/\/.*)?/, "cacheLife({ stale: 4294967294, revalidate: 4294967294, expire: 4294967294 }); // How your pages are cached stays as it was.")}`);
            expect(unwired(renewedLayout(hourly))).toBe(page(BODY));
        }
        expect(renewedLayout(page(BODY))).toBe(page(BODY));
        // Another use of the same word keeps the line that loads it.
        const alsoTheirs = `${loads}${page(BODY.replace("{children}\n", "{children}\n        <Tunnels />\n"))}\nexport const keep = () => cacheLife("days");\n\n${part}`;
        expect(unwired(alsoTheirs)).toBe(`import { cacheLife } from "next/cache";\n${page(BODY)}\nexport const keep = () => cacheLife("days");\n`);
    });

    it("has the plugin's own file beside it, which is known again in any layout", () => {
        for (const keepsParts of [true, false]) {
            for (const wasOneLine of [true, false]) {
                const own = tunnelsFile(keepsParts, wasOneLine);
                expect(wrongIn(own, "decoy-tunnels.tsx")).toEqual([]);
                expect(wasOneLineIn(own)).toBe(wasOneLine);
                expect(wasOneLineIn(own.replace(/"/g, "'").replace(/;$/gm, "").replace(/^ {4}/gm, "\t"))).toBe(wasOneLine);
                expect(own.includes('"use cache"')).toBe(keepsParts);
                // A formatter that keeps its lines short puts what is returned in brackets, and each of its attributes on a line.
                const narrow = own.replace(/return <div hidden dangerouslySetInnerHTML=\{\{ __html: await tunnels\(\) \}\} \/>;/, "return (\n    <div\n      hidden\n      dangerouslySetInnerHTML={{\n        __html: await tunnels(),\n      }}\n    />\n  )");
                expect(narrow).not.toBe(own);
                expect(wasOneLineIn(narrow)).toBe(wasOneLine);
            }
        }
        expect(wasOneLineIn(tunnelsFile(false).replace("hidden", "className='x'"))).toBeNull();
    });
});

describe("the file that stands in front of a website's own", () => {
    it("is known again, with the word that keeps a linter away and without", () => {
        for (const front of [frontFile("proxy", "proxy.site.ts", true), frontFile("middleware", "src/middleware.site.ts", false)]) {
            const name = front.includes("middleware") ? "src/middleware.ts" : "proxy.ts";
            expect(wrongIn(front, name)).toEqual([]);
            expect([isFrontFile(name, front), isFrontFile(name, `${QUIET}${front}`), isFrontFile(name, front.replace("(site)", "(site, {})"))]).toEqual([true, true, false]);
        }
        expect(isOurNextFile(`${QUIET}${nextFile("proxy")}`)).toBe(true);
        expect([siteFile("proxy.page.ts"), siteFile("src/middleware.js")]).toEqual(["proxy.page.site.ts", "src/middleware.site.js"]);
    });

    it("takes over what other files loaded from the website's own, and gives it back", () => {
        const test = 'import guard, { config } from "../middleware";\nimport { other } from "../lib/middleware";\nimport next from "next-auth/middleware";\nimport all from "@/middleware";\nconst later = () => import("~/middleware.js");\nvi.mock(\'../middleware\', () => ({}));\n// from "../middleware"\n';
        const moved = loadingFrom(test, "src/tests/middleware.test.ts", "src/middleware.ts", "src/middleware.site.ts");
        expect(moved).toBe('import guard, { config } from "../middleware.site";\nimport { other } from "../lib/middleware";\nimport next from "next-auth/middleware";\nimport all from "@/middleware.site";\nconst later = () => import("~/middleware.site.js");\nvi.mock(\'../middleware.site\', () => ({}));\n// from "../middleware"\n');
        expect(loadingFrom(moved, "src/tests/middleware.test.ts", "src/middleware.site.ts", "src/middleware.ts")).toBe(test);
        // The same words in another folder are another file.
        expect(loadingFrom('export * from "./middleware";', "lib/index.ts", "middleware.ts", "middleware.site.ts")).toBe('export * from "./middleware";');
    });

    it("knows by which words of Next.js's own a matcher goes that no proxy ever sees", () => {
        const config = (matcher: string) => `export default guard;\nexport const config = { matcher: ${matcher} };\n`;
        expect(notSeenBy(config('[{ source: "/x", missing: [{ type: "header", key: "Next-Router-Prefetch" }, { type: "header", key: "purpose", value: "prefetch" }] }, { source: "/y", has: [{ type: "header", key: "RSC" }, { type: "cookie", key: "rsc" }] }]'))).toEqual(["next-router-prefetch", "rsc"]);
        for (const plain of [config('["/x"]'), config('"/x"'), config("PATHS"), "export default guard;"]) {
            expect(notSeenBy(plain)).toEqual([]);
        }
    });
});

describe("the settings of a website for Next.js", () => {
    const NAME = "proxyClientMaxBodySize";
    const WHY = "// Cantic Decoy: files that people send arrive whole, up to this size.";
    const by = (source: string, megabytes = 30) => wireConfig(source, NAME, megabytes);

    it("get the limit in the object that Next.js is given, and are as they were once it is taken out", () => {
        const given: [what: string, source: string, wired: string][] = [
            ["a constant with its type", 'import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {\n  /* config options here */\n};\n\nexport default nextConfig;\n', `const nextConfig: NextConfig = {\n  ${WHY}\n  experimental: { ${NAME}: "30mb" },\n  /* config options here */\n};`],
            ["an empty one", "/** @type {import('next').NextConfig} */\nconst nextConfig = {};\n\nmodule.exports = nextConfig;\n", `const nextConfig = {\n  ${WHY}\n  experimental: { ${NAME}: "30mb" },\n};`],
            ["on one line", "module.exports = { reactStrictMode: true };\n", `module.exports = {\n  ${WHY}\n  experimental: { ${NAME}: "30mb" },\n reactStrictMode: true };`],
            ["with single quotes and tabs", "import a from './a';\n\nexport default {\n\timages: { domains: ['x'] },\n};\n", `export default {\n\t${WHY}\n\texperimental: { ${NAME}: '30mb' },\n\timages:`],
            ["with such settings already", "const nextConfig = {\n    experimental: {\n        serverActions: { bodySizeLimit: \"2mb\" },\n    },\n};\nexport default nextConfig;\n", `    experimental: {\n        ${WHY}\n        ${NAME}: "30mb",\n        serverActions:`],
            ["with such settings on one line", "const nextConfig = {\n  experimental: { ppr: true },\n};\nexport default nextConfig;\n", `  experimental: {\n    ${WHY}\n    ${NAME}: "30mb",\n   ppr: true },`],
            ["given to a plugin of its own", 'const withMDX = createMDX({ extension: /\\.mdx?$/ });\nconst mdxConfig = { a: 1 };\nconst nextConfig = {\n  images: {},\n};\nexport default withMDX(nextConfig);\n', `const nextConfig = {\n  ${WHY}`],
            // The settings of that plugin are none of Next.js's: with ours in them it did not start.
            ["beside the settings of a plugin", 'const pwaConfig = {\n  dest: "public",\n};\n\nexport default withPWA(pwaConfig)({\n  reactStrictMode: true,\n});\n', `export default withPWA(pwaConfig)({\n  ${WHY}`],
            ["by another name, and said to be so", "const sentryConfig = { org: \"acme\" };\n/** @type {import('next').NextConfig} */\nconst options = {\n  reactStrictMode: true,\n};\nexport default withSentry(sentryConfig)(options);\n", `const options = {\n  ${WHY}`],
            ["by the usual name for any", "const config = {\n  reactStrictMode: true,\n};\nmodule.exports = withNx(config);\n", `const config = {\n  ${WHY}`],
            ["in a function", "export default async (phase) => {\n  /** @type {import('next').NextConfig} */\n  const nextConfig = {\n    reactStrictMode: true,\n  };\n  return nextConfig;\n};\n", `  const nextConfig = {\n    ${WHY}\n    experimental:`],
            ["with others only noted", 'const nextConfig = {\n    reactStrictMode: true,\n    // experimental: { ppr: true },\n    /* proxyClientMaxBodySize */\n    images: { domains: ["https://cdn.example"] },\n};\nexport default nextConfig;\n', `const nextConfig = {\n    ${WHY}\n    experimental: { ${NAME}: "30mb" },\n    reactStrictMode: true,\n    // experimental: { ppr: true },`],
        ];
        for (const [what, source, part] of given) {
            const wired = by(source) as string;
            expect(wired, what).toContain(part);
            expect(wrongIn(wired, "next.config.ts"), what).toEqual([]);
            expect(by(wired), what).toBe("already");
            expect(unwired(wired), what).toBe(source);
        }
    });

    it.each([
        ["are made by a function", "export default async () => ({});"],
        ["are loaded from another file", "module.exports = require('./other');"],
        ["are not given at all", "const nextConfig = {};"],
        ["may be one of two", "const aConfig = {};\nconst bConfig = {};\nexport default merge(aConfig, bConfig);"],
        ["are given to a plugin with its own among them", 'module.exports = withPWA({ dest: "public", reactStrictMode: true });'],
        ["have such settings written somewhere else", "const experimental = { ppr: true };\nconst nextConfig = {\n    experimental,\n};\nexport default nextConfig;\n"],
        ["take such settings from somewhere else", "const nextConfig = {\n    experimental: shared,\n};\nexport default nextConfig;\n"],
        ["may bring such settings along", "const nextConfig = {\n    ...shared,\n};\nexport default nextConfig;\n"],
        ["get such settings later on", "const nextConfig = {};\nnextConfig.experimental = { ppr: true };\nexport default nextConfig;\n"],
        ["say that word another way", 'const nextConfig = { "experimental": { ppr: true } };\nexport default nextConfig;\n'],
        ["are empty", ""],
    ])("are left alone when they %s", (_why, source) => {
        expect(by(source)).toBeNull();
    });

    it("are left alone when there is a limit in them", () => {
        expect(by('export default { experimental: { proxyClientMaxBodySize: "1gb" } };')).toBe("already");
        expect(by('export default { experimental: { middlewareClientMaxBodySize: "20mb" } };')).toBe("already");
    });

    it("are freed as well of what version 0.8.0 put into them", () => {
        const old = `experimental: { ${NAME}: "100mb" },`;
        for (const [before, during] of [
            ["const nextConfig = {\n    images: {},\n};\n", `const nextConfig = {\n    ${WHY}\n    ${old}\n    images: {},\n};\n`],
            ["module.exports = { images: {} };\n", `module.exports = {\n    ${WHY}\n    ${old}\n     images: {} };\n`],
            ["const nextConfig = {};\n", `const nextConfig = {\n    ${WHY}\n    ${old}\n    };\n`],
            ["export default {\n  experimental: {\n    typedRoutes: true,\n  },\n};\n", `export default {\n  experimental: { ${NAME}: "100mb",\n    typedRoutes: true,\n  },\n};\n`],
        ]) {
            expect(unwired(during), during).toBe(before);
        }
    });

    it("are the plugin's own where there were none, whatever limit is in them", () => {
        expect([ownConfig(NAME, 30), ownConfig("middlewareClientMaxBodySize", 100).replace(/"/g, "'"), `${ownConfig(NAME, 51)}\n`].map(isOwnConfig)).toEqual([true, true, true]);
        expect(isOwnConfig(ownConfig(NAME, 30).replace("experimental", "images: {}, experimental"))).toBe(false);
    });

    it("say a thing themselves only where it is written out in them", () => {
        expect(settingOf('export default { output: "export", a: { output: "x" } };', "output")).toBe("export");
        expect(settingOf('export default { a: { output: "export" } };', "output")).toBeUndefined();
        expect(settingOf('export default { output: isStatic ? "export" : undefined };', "output")).toBeUndefined();
    });
});

describe("how large a file a website speaks of", () => {
    it("is read however it is written", () => {
        for (const [code, size] of [
            ["const MAX = 25 * 1024 * 1024;", 25],
            ["const MAX = 1024 * 1024 * 25;", 25],
            ["limits: { fileSize: 12 * 1024 ** 2 }", 12],
            ["const MAX = 40 * 1000 * 1000", 40],
            ["maxFileSize: 52428800,", 50],
            ["const limit = 8 * MB;", 8],
            ["const limit = 8 << 20;", 8],
            ["const limit = 15e6;", 15],
            ['bodySizeLimit: "50mb"', 50],
            ["<p>Up to 75 MB, or 60 MiB</p>", 75],
            ["// 900 MB\nconst id = 123456789; const wide = 1024;", 0],
            ["5 minutes, 30 members, 4 mbps", 0],
        ] as const) {
            expect(sizeIn(code), code).toBe(size);
        }
        // What is sent with a file comes on top of it.
        expect([0, 5, 29, 30, 50, 99, 100, 700].map(limitFor)).toEqual([30, 30, 30, 31, 51, 100, 100, 100]);
    });
});

describe("the file that starts an Express server", () => {
    it("has the plugin right after the app is made, in the file's own style", () => {
        const common = 'const express = require("express");\nconst helmet = require("helmet");\n\nconst app = express();\napp.use(helmet());\napp.listen(3000);\n';
        expect(wireExpress(common, false)).toBe(
            'const express = require("express");\nconst helmet = require("helmet");\n\nconst { decoyNode } = require("@cantic/decoy/node");\nconst app = express();\napp.use(decoyNode()); // Cantic Decoy: must stay first\napp.use(helmet());\napp.listen(3000);\n',
        );
        const modern = "import express from 'express'\n\n  const server = express()\n  server.get('/', home)\n";
        expect(wireExpress(modern, false)).toBe(
            "import express from 'express'\nimport { decoyNode } from '@cantic/decoy/node'\n\n  const server = express()\n  server.use(decoyNode()) // Cantic Decoy: must stay first\n  server.get('/', home)\n",
        );
        expect(wireExpress("const app = express();\n", true)).toBe('import { decoyNode } from "@cantic/decoy/node";\nconst app = express();\napp.use(decoyNode()); // Cantic Decoy: must stay first\n');
        expect(wireExpress("const app = require('express')();\n", false)).toBe("const { decoyNode } = require('@cantic/decoy/node');\nconst app = require('express')();\napp.use(decoyNode()); // Cantic Decoy: must stay first\n");
        // Without a semicolon the bracket below would be taken for what is given to it.
        expect(wireExpress("const express = require('express')\nconst app = express()\n;[a, b].forEach(use)\n", false)).toContain("app.use(decoyNode()) // Cantic");
        expect(wireExpress("const express = require('express')\nconst app = express();\n(async () => {})()\n", false)).toContain("app.use(decoyNode()); // Cantic");
        for (const source of [common, modern]) {
            expect(unwired(wireExpress(source, false) ?? "")).toBe(source);
        }
    });

    it("finds its place however a file loads what it needs", () => {
        const app = "const app = express();\napp.listen(3000);\n";
        const modern = [
            `import express from "express";\nimport {\n    listOrders,\n    readOrder,\n} from "./orders.js";\n\n${app}`,
            `import express from "express"; import a from "./a.js";\nimport "./b.js"; // import nothing\n/*\nimport c from "c";\n*/\n${app}`,
            `import express, {\n    type Request,\n} from "express";\nimport data from "./data.json" with { type: "json" };\nimport * as path from "node:path"\nconst later = () => import("./later.js");\n${app}`,
            `// import one from "one";\n${app}`,
            `#!/usr/bin/env node\n"use strict";\n${app}`,
        ];
        for (const source of modern) {
            const wired = wireExpress(source, true) ?? "";
            expect(wrongIn(source, "server.ts"), source).toEqual([]);
            expect(wrongIn(wired, "server.ts"), wired).toEqual([]);
            expect(wired.split("\n").some((line) => /^import \{ decoyNode \} from "@cantic\/decoy\/node";?$/.test(line)), source).toBe(true);
            expect(wired).toMatch(/const app = express\(\);\napp\.use\(decoyNode\(\)\)/);
            expect(unwired(wired)).toBe(source);
        }
        expect(wireExpress(modern[4], true)).toContain('#!/usr/bin/env node\n"use strict";\nimport { decoyNode }');
        // An older file loads things wherever it likes: the line goes where the app is, and nowhere else can it be seen from there.
        const older: [string, string][] = [
            ["one const for several", `const express = require("express"),\n    path = require("path");\n\n${app}`],
            ["in an if", `const express = require("express");\nif (process.env.DEV) {\n    const morgan = require("morgan");\n}\n${app}`],
            ["in a function", `const express = require("express");\nfunction later() {\n    const path = require("path");\n}\n${app}`],
            ["with settings over several lines", `const express = require("express");\nconst pino = require("pino-http")({\n    level: "info",\n});\n${app}`],
            ["in a function that makes the app", `const express = require("express");\nmodule.exports = () => {\n    const app = express(); // the app\n    return app;\n};\n`],
        ];
        for (const [what, source] of older) {
            const wired = wireExpress(source, false) ?? "";
            expect(wrongIn(wired, "server.js"), what).toEqual([]);
            expect(wired, what).toMatch(/^( *)const \{ decoyNode \} = require\("@cantic\/decoy\/node"\);\n\1const app = express\(\);.*\n\1app\.use\(decoyNode\(\)\);/m);
            expect(unwired(wired), what).toBe(source);
        }
        // As Express's own examples write it.
        for (const own of ["var app = module.exports = express();\napp.listen(3000);\n", "const app = (module.exports = express());\napp.listen(3000);\n"]) {
            const wired = wireExpress(own, false) ?? "";
            expect(wrongIn(wired, "server.js"), own).toEqual([]);
            expect(wired).toContain("express()");
            expect(wired).toMatch(/\n(?:var|const) app = .*;\napp\.use\(decoyNode\(\)\);/);
            expect(unwired(wired)).toBe(own);
        }
        for (const none of ["/*\nconst app = express();\n*/\n", 'const app = require("express-ws")();\n', "exports.app = express();\n"]) {
            expect(wireExpress(none, false), none).toBeNull();
        }
    });

    it("of several apps in a file takes the one that is served, and none where that cannot be told", () => {
        const load = 'const express = require("express");\n';
        const place = (source: string) => /(\w+)\.use\(decoyNode\(\)\)/.exec(wireExpress(source, false) ?? "")?.[1];
        expect(place(`${load}const admin = express();\nconst app = express();\napp.use("/admin", admin);\napp.listen(3000);\n`)).toBe("app");
        expect(place(`${load}const app = express();\nconst api = express();\nhttp.createServer(api).listen(3000);\n`)).toBe("api");
        expect(place(`${load}const app = express();\nconst api = express();\nmodule.exports = app;\n`)).toBe("app");
        expect(place(`${load}const app = express();\nconst api = express();\n`)).toBeUndefined();
        expect(place(`${load}const app = express();\nconst api = express();\napp.listen(1);\napi.listen(2);\n`)).toBeUndefined();
    });
});

it("reads code past what is only noted in it", () => {
    expect(codeOf('const a = "https://x.example/*y*/"; // b\n/* c\n d */ const e = `//f`;')).toBe('const a = "https://x.example/*y*/";     \n    \n      const e = `//f`;');
});
