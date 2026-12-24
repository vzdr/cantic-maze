// How a website that runs in Node.js is started: by a script in its package.json. It says which file of the website's own that is, and there the plugin goes (wireStart in
// wiring.ts). Only where a program out of node_modules is the whole of the server has the script load the plugin first, and is put back to the letter.

import { entriesAt, entryOf } from "./manifest.js";
import { PACKAGE } from "./wiring.js";

const START = `${PACKAGE}/start`;
/** What has Node load the plugin before anything else. */
export const FIRST = `--import ${START}`;
/** What is said wherever somebody may write that: Node stops there where it finds no such package, and nothing in the plugin can help it. */
export const NEEDS_THE_PACKAGE = "The package has to be in node_modules where this runs: without it Node does not start your website.";
/** The same where the command of a tool is written as the file behind it. By this sign it gets its name back. */
const FIRST_OF_TOOL = `--import=${START}`;

/**
 * Programs that are a whole server, by the command that starts them: the package that each is in, and what it is given besides. Nothing of the website's own code runs before them. They come out
 * of node_modules themselves, so whatever else is in there is there as well.
 */
export const TOOLS: Record<string, { from: string; given: string }> = {
    "react-router-serve": { from: "@react-router/serve", given: " ./build/server/index.js" },
    "remix-serve": { from: "@remix-run/serve", given: " ./build/server/index.js" },
    n8n: { from: "n8n", given: " start" },
    directus: { from: "directus", given: " start" },
    "node-red": { from: "node-red", given: "" },
    verdaccio: { from: "verdaccio", given: "" },
};

/** The commands of a script, and what stands between them. */
const COMMANDS = /(?:"[^"]*"|'[^']*'|[^"'&|;])+|[&|;]+/g;
/** What stands before a command and only sets something for it. */
const SETS = String.raw`^\s*(?:(?:\w+=(?:"[^"]*"|'[^']*'|[^\s"']*)|cross-env|env|exec|dotenv(?:\s+-\w+\s+[^\s-]\S*)*\s+--)\s+)*`;
const RUNS_NODE = new RegExp(`${SETS}(?:[\\w./-]*/)?(?:node|tsx)\\s(.*)$`, "s");
const RUNS_FASTIFY = new RegExp(`${SETS}fastify\\s+start\\s(.*)$`, "s");
const RUNS_TOOL = new RegExp(`(${SETS})(${Object.keys(TOOLS).join("|")})(\\s.*|)$`, "s");
/** With these Node runs no website: a line of code, a check, a test, or something that starts anew with every change. */
const RUNS_NONE = /^(?:-[epcvhi]|--(?:eval|print|check|test|watch|watch-path|version|help|run|interactive))(?:=|$)/;
/** And after these comes something that is no file to run. */
const TAKES_MORE = /^(?:-[rC]|--(?:require|import|loader|experimental-loader|env-file|env-file-if-exists|conditions|title|tsconfig))$/;

/** The file that Node runs, by what stands after "node". What comes behind it is the website's own. Null where that is none. */
function fileIn(rest: string): string | null {
    const words = rest.match(/"[^"]*"|'[^']*'|\S+/g) ?? [];
    for (let at = 0; at < words.length; at++) {
        if (!words[at].startsWith("-")) {
            return words[at] === "watch" ? null : words[at].replace(/^(["'])(.*)\1$/, "$2");
        }
        if (RUNS_NONE.test(words[at])) {
            return null;
        }
        at += TAKES_MORE.test(words[at]) ? 1 : 0;
    }
    return null;
}

/** The files that a script has Node run, as they stand in it. */
const filesRunBy = (script: string): string[] =>
    [...script.matchAll(COMMANDS)].flatMap(([command]) => {
        const node = RUNS_NODE.exec(command)?.[1];
        // Fastify's own command is given the website's file among other things.
        const fastify = RUNS_FASTIFY.exec(command)?.[1].split(/\s+/).filter((word) => /^[^-].*\.[cm]?[jt]s$/.test(word)) ?? [];
        return [...(node === undefined ? [] : [fileIn(node)]), ...fastify].filter((file) => file !== null);
    });

/**
 * A script in which a program that is a whole server loads the plugin first. It is given back as it is where there is none, or where that is so already.
 * fileOf finds the file behind such a command: that is a link on some computers, and a script for the shell on others.
 */
export function startedFirst(script: string, fileOf: (tool: string) => string | null): string {
    if (script.includes(START)) {
        return script;
    }
    return script.replace(COMMANDS, (command) => {
        const [, sets, tool, given] = RUNS_TOOL.exec(command) ?? [];
        const file = tool === undefined ? null : fileOf(tool);
        return file === null ? command : `${sets}node ${FIRST_OF_TOOL} ${file}${given}`;
    });
}

/** The same script without the plugin, as it was, and as it was before somebody had Node load it first by hand. */
export const startedAlone = (script: string): string =>
    script
        .replace(new RegExp(`node ${FIRST_OF_TOOL} (?:\\.\\.?/)+node_modules/(${Object.values(TOOLS).map(({ from }) => from).join("|")})/\\S+`, "g"), (whole, from: string) => Object.keys(TOOLS).find((tool) => TOOLS[tool].from === from) ?? whole)
        .replaceAll(` ${FIRST}`, "");

/** The scripts that start a website where it runs. The others are for whoever works on it. */
const STARTS = /^(?:start|serve|server|prod|production)(?![a-z])(?!.*(?:dev|debug|test|watch|local))/i;

/** Writes some scripts of a package.json another way, and leaves every other letter of it alone. Gives the text, and the names of the scripts that are different now. */
export function withScripts(source: string, change: (script: string, name: string) => string): { text: string; names: string[] } {
    const scripts = entryOf(source, "scripts");
    const names: string[] = [];
    let text = source;
    for (const { name, from, to } of scripts === undefined || source[scripts.from] !== "{" ? [] : entriesAt(source, scripts.from).reverse()) {
        const said = source.slice(from, to);
        const script: unknown = JSON.parse(said);
        // What is written with signs that it does not need would come back another way.
        const anew = typeof script === "string" && JSON.stringify(script) === said ? change(script, name) : script;
        if (anew !== script) {
            text = text.slice(0, from) + JSON.stringify(anew) + text.slice(to);
            names.unshift(name);
        }
    }
    return { text, names };
}

/** The files that Node runs to start the website where it runs, by the scripts of its package.json. */
export const filesStarted = (source: string): string[] => [...new Set(scriptsOf(source).flatMap(({ name, script }) => (STARTS.test(name) ? filesRunBy(script) : [])))];

/** The same package.json with the plugin loaded first by every script that starts such a program where it runs. */
export const pluginFirst = (source: string, fileOf: (tool: string) => string | null) => withScripts(source, (script, name) => (STARTS.test(name) ? startedFirst(script, fileOf) : script));
/** The same where that was done before, and the file behind the command of a tool has another name by now. */
export const pluginAnew = (source: string, fileOf: (tool: string) => string | null) =>
    withScripts(source, (script) => {
        const anew = script.includes(FIRST_OF_TOOL) ? startedFirst(startedAlone(script), fileOf) : script;
        return anew.includes(START) ? anew : script;
    });
export const pluginGone = (source: string): string => withScripts(source, startedAlone).text;

/** The scripts of a package.json, in their order. */
export function scriptsOf(source: string): { name: string; script: string }[] {
    const all: { name: string; script: string }[] = [];
    withScripts(source, (script, name) => (all.unshift({ name, script }), script));
    return all;
}

// ---- The files that a host goes by.

/** The names of such files. */
export const HOSTS_GO_BY = /^(?:(?:.+\.)?Dockerfile(?:\..+)?|Procfile(?:\..+)?|(?:docker-)?compose(?:\..+)?\.ya?ml|fly\.toml|render\.yaml|railway\.(?:json|toml)|nixpacks\.toml|.+\.service)$/i;
