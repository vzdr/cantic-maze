// What a website's scripts say of how it is started, and how they are had to load the plugin first (scripts.ts). The whole way through is in cli.test.ts.

import { describe, expect, it } from "vitest";

import { filesStarted, pluginFirst, pluginGone, startedAlone, startedFirst } from "../src/scripts.js";

const FILES: Record<string, string> = { "react-router-serve": "./node_modules/@react-router/serve/bin.cjs", n8n: "../../node_modules/n8n/bin/n8n", "node-red": "./node_modules/node-red/red.js" };
const fileOf = (tool: string) => FILES[tool] ?? null;
const FIRST = "--import @cantic/decoy/start";
const OF_TOOL = "node --import=@cantic/decoy/start";

describe("a script that starts a program which is the whole server", () => {
    it.each([
        // The file behind the command: what npm puts in its place is a script for the shell with pnpm, and on Windows.
        ["react-router-serve ./build/server/index.js", `${OF_TOOL} ./node_modules/@react-router/serve/bin.cjs ./build/server/index.js`],
        ["cross-env NODE_ENV=production react-router-serve build/server/index.js", `cross-env NODE_ENV=production ${OF_TOOL} ./node_modules/@react-router/serve/bin.cjs build/server/index.js`],
        ["npm run build && N8N_PORT=80 n8n start", `npm run build && N8N_PORT=80 ${OF_TOOL} ../../node_modules/n8n/bin/n8n start`],
        ["node-red", `${OF_TOOL} ./node_modules/node-red/red.js`],
    ])("loads the plugin first, and is put back to the letter: %s", (script, anew) => {
        expect(startedFirst(script, fileOf)).toBe(anew);
        expect(startedFirst(anew, fileOf)).toBe(anew);
        expect(startedAlone(anew)).toBe(script);
    });

    it.each(["node server.js", "NODE_ENV=production node dist/main", "tsx src/index.ts", "fastify start -l info app.js", "nest start", "next start", "pm2 start n8n", "remix-serve build/index.js", "node-red-admin list", "node"])(
        "is none, and is left as it is, where the website's own code is run or nothing of the kind is there: %s",
        (script) => {
            expect(startedFirst(script, fileOf)).toBe(script);
            expect(startedAlone(script)).toBe(script);
        },
    );

    it("is the one thing that is different in a package.json, however that is written, and goes out of it with what somebody wrote there by hand", () => {
        const source = `{\n\t"name": "shop",  "version": "1.0.0",\n\t"config": { "scripts": { "start": "n8n start" }, "list": [1, {"start": "n8n start"}, "}"] },\n\t"scripts": {\n\t\t"dev": "n8n start --tunnel",\n\t\t"start":"n8n start",\n\t\t"start:dev": "n8n start",\n\t\t"start:prod" : "n8n start --name \\"my shop\\"",\n\t\t"startle": "n8n start",\n\t\t"web": "node server.js"\n\t},\n\t"license": "MIT" }`;
        const { text, names } = pluginFirst(source, fileOf);
        expect(names).toEqual(["start", "start:prod"]);
        expect(text).toBe(source.replace('"start":"n8n start"', `"start":"${OF_TOOL} ../../node_modules/n8n/bin/n8n start"`).replace('"start:prod" : "n8n ', `"start:prod" : "${OF_TOOL} ../../node_modules/n8n/bin/n8n `));
        expect(pluginGone(text)).toBe(source);
        // Left there without the package it would keep the website from starting.
        expect(pluginGone(text.replace('"node server.js"', `"node ${FIRST} server.js"`))).toBe(source);
        for (const without of ['{ "name": "shop" }', '{ "scripts": {} }', '{ "scripts": "n8n start" }', '{ "scripts": { "start": "n8\\u006e start" } }', '{ "scripts": { "start": ["n8n start"] } }']) {
            expect(pluginFirst(without, fileOf)).toEqual({ text: without, names: [] });
        }
    });
});

describe("which file starts a website", () => {
    it("is what Node is given in the scripts that start it where it runs", () => {
        const of = (scripts: Record<string, string>) => filesStarted(JSON.stringify({ scripts }));
        for (const [script, files] of [
            ["node server.js", ["server.js"]],
            ["node .", ["."]],
            ["NODE_ENV=production node --env-file=.env -r newrelic server.js -p 80", ["server.js"]],
            ["cross-env NODE_ENV=production PORT=80 node ./bin/www", ["./bin/www"]],
            ["dotenv -e .env -- node 'my server.js'", ["my server.js"]],
            ["npm run migrate && node server.js", ["server.js"]],
            ["node api.js & node web.js", ["api.js", "web.js"]],
            ["tsx src/index.ts", ["src/index.ts"]],
            ["/usr/bin/node dist/main", ["dist/main"]],
            ["fastify start -l info -p 80 dist/app.js", ["dist/app.js"]],
            ["fastify start app.ts --options", ["app.ts"]],
            ...["nest start", "node --watch server.js", "tsx watch src/index.ts", "node -e 'start()'", "node --test", "node --run serve", "pkill node && npm run serve", "forever start -c node server.js", 'pm2 start server.js --name "node shop"', "nodemon server.js", "n8n start", "node"].map((one) => [one, []] as const),
        ] as [string, string[]][]) {
            expect(of({ start: script }), script).toEqual(files);
        }
        expect(of({ start: "nest start", "start:dev": "node dev.js", "start:prod": "node dist/main", test: "node test.js" })).toEqual(["dist/main"]);
        expect([of({ dev: "node dev.js" }), filesStarted("{}")]).toEqual([[], []]);
    });
});
