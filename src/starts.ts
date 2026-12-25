// How a website in another language is started, and where it listens then, as far as its folder says. A Dockerfile has the words that start it, a file of Docker Compose may
// have others, and so has a Procfile. From those it is told whether what stands in front of it (keep.ts) can start it at another port, and what has to be said for that.
// Where this is not certain it is said why not: what is changed on a guess may take a website down.

import { portIn, portNames, type Server, serverOf, startsAt } from "./ports.js";
import { textOf, under, yamlOf } from "./yaml.js";

/** The website's folder, as far as it is asked here. */
export interface Folder {
    /** What it is written in and built with, such as "in Java, on Spring Boot". */
    kind: string;
    /** What a file says, by the name that it has in a command, and null where there is none. */
    read(name: string): string | null;
    /** Its code, and what that is set to. */
    code(): { name: string; text: string }[];
}

export interface Start {
    /** Where it listens as things are, and 0 where only a setting says it that is not in the folder. */
    port: number;
    /** What is said before the "--", so that it is given another port. Nothing, where its own words say one. */
    flag: string[];
    /** The words that start it, for whoever is told. */
    starts: string;
}
export interface Not {
    whyNot: string;
    /** What has to change before anything can stand in front at all. Without it something may still stand beside the website, and hand its visitors on. */
    first?: string;
    /** What could be changed for it to go in by itself after all. */
    better?: string;
}
const not = (whyNot: string, first?: string): Not => ({ whyNot, ...(first === undefined ? {} : { first }) });
/** The port stands somewhere, or nobody knows where. A website that goes by a setting can be given another one. */
const fixed = (whyNot: string, setting = "PORT"): Not => ({ whyNot, better: `Have it listen at the port that the setting ${setting} says, and run this again.` });

const SPEAKS_ITSELF = not("your website speaks HTTPS itself, and Cantic Maze has to come behind whatever does", "Have a web server speak HTTPS for it, such as Caddy, and let your website speak plain HTTP behind that. Then run this again.");
const AT_A_FILE = "Have it listen at a port, such as 0.0.0.0:8000, and run this again.";
/** What speaks HTTPS with its visitors itself. What stands in front of a website speaks plain HTTP, and would take the place of that. */
const SPEAKS_HTTPS = /(?:^|\s)--?(?:ssl|tls|cert|key)[\w-]*|\bserver\.ssl\b|\.(?:crt|pem|pfx|p12|jks)\b|\bhttps:\/\/(?:[+*]|0\.0\.0\.0|\[::\])/i;
/** Settings that a server is told to read from a file. */
const FROM_A_FILE = /(?:^|\s)(?:-c|-C|--config(?:-file)?|--ini)[\s=]+["']?(?:file:|python:)?([\w./-]+)/;
/** What a script begins with that a shell reads. */
export const A_SHELL = /(?:^|\/)(?:ba|da|z|a)?sh$/;
/** Whether a file is a script that a shell reads. */
const isScript = (name: string, text: string | null): boolean => text !== null && (/\.(?:sh|bash)$/.test(name) || /^#!.*\b(?:ba|da|z|a)?sh\b/.test(text));

/** Where code, or a file of settings, reads its port from a setting: "ENV.fetch("PORT", 3000)", "os.Getenv("PORT")". It gives the setting, and what holds without it. */
function readIn(text: string): { name: string; otherwise: number } | null {
    const found = [...text.matchAll(/(?:getenv|environ|env|var|LookupEnv|GetEnvironmentVariable|get_env|fetch_env!?|option_env!?)[^\n"'`]{0,20}["'`]((?:HTTP_|SERVER_|APP_|WEB_|LISTEN_)?PORT)["'`]([^]{0,160})/gi), ...text.matchAll(/\$\{((?:HTTP_|SERVER_|APP_|WEB_|LISTEN_)?PORT)\b([^\n]{0,20})/g)];
    const its = found.find(([, name]) => name.toUpperCase() === "PORT") ?? found[0];
    return its === undefined ? null : { name: its[1].toUpperCase(), otherwise: Number(/(?<![\w.])(\d{4,5}|80)(?![\w.])/.exec(its[2].split(/_?PORT["'`]/)[0])?.[1] ?? 0) };
}
/** How that is said to what stands in front. */
const flagFor = (name: string, port: number): string[] => ["--port", port > 0 ? `${name}:${port}` : name];

/** What a file of settings says of the port. Null where it says nothing. */
function saidIn(text: string, file: string, or: number): Omit<Start, "starts"> | Not | null {
    if (/^[^#\n]*\b(?:bind|listen|socket)\b[^\n]*(?:unix:|=\s*\/)/m.test(text)) {
        return not(`${file} has your website listen at a file in the place of a port`, AT_A_FILE);
    }
    const read = readIn(text);
    if (read !== null) {
        return { port: read.otherwise || or, flag: flagFor(read.name, read.otherwise || or) };
    }
    return /^[^#\n]*\b(?:port|bind|listen|http(?:-socket)?)\b[^\n]*?\d{2,5}/im.test(text) ? fixed(`${file} says at which port your website listens`) : null;
}

/** By which setting a website in Java is told its port, by what it is built with. */
const IN_JAVA: [built: RegExp, setting: string, names: string[]][] = [
    [/Spring Boot/, "SERVER_PORT", ["server", "port"]],
    [/Quarkus/, "QUARKUS_HTTP_PORT", ["quarkus", "http", "port"]],
    [/Micronaut/, "MICRONAUT_SERVER_PORT", ["micronaut", "server", "port"]],
];
function inJava({ kind, code }: Folder): Omit<Start, "starts"> | Not | null {
    const [, setting, names] = IN_JAVA.find(([built]) => built.test(kind)) ?? [];
    if (setting === undefined || names === undefined) {
        return null;
    }
    const said = new Set<string>();
    for (const { name, text } of code().filter(({ name: one }) => /(?:^|\/)application[\w-]*\.(?:properties|ya?ml)$/.test(one))) {
        if (name.endsWith(".properties")) {
            [...text.matchAll(new RegExp(`^\\s*(?:%\\w+\\.)?${names.join("\\.")}\\s*[=:]\\s*(\\S+)`, "gm"))].forEach(([, value]) => said.add(value));
            continue;
        }
        // One file may hold several, each for another occasion.
        for (const part of text.split(/^---.*$/m)) {
            const yaml = yamlOf(part);
            if (yaml === null && /\bport\s*:/.test(part)) {
                return not(`what ${name} says is not known here`);
            }
            const value = textOf(under(yaml ?? undefined, ...names)) || textOf(under(yaml ?? undefined, names.join(".")));
            if (value !== "") {
                said.add(value);
            }
        }
    }
    const [value = "8080", another] = said;
    const [, name, otherwise] = /^\$\{([A-Z][A-Z0-9_]*)(?::(\d+))?\}$/.exec(value) ?? [];
    if (another !== undefined || (name === undefined && !/^\d{2,5}$/.test(value))) {
        return not(another !== undefined ? "its settings say several ports" : `its settings say "${value}" where its port is`);
    }
    const port = Number(otherwise ?? (name === undefined ? value : 8080));
    return { port, flag: flagFor(name ?? setting, port) };
}

/** A website in .NET goes by its own setting, unless its code or a file says an address: that comes first there. */
function inNet({ code }: Folder, { settings, port }: Server): Omit<Start, "starts"> | Not {
    const says = code().find(({ name, text }) =>
        /\.(?:cs|fs|vb)$/.test(name) ? /\bUseUrls\s*\(\s*"|\.Run\s*\(\s*"https?:|\bListen(?:AnyIP|Localhost)?\s*\([^)\n]*\b\d{2,5}\b/.test(text) : /(?:^|\/)appsettings[\w.]*\.json$/.test(name) && !/Development/.test(name) && /"Kestrel"[^]*"Url"\s*:/.test(text),
    );
    return says === undefined ? { port, flag: flagFor(settings[0], port) } : fixed(`${says.name} says at which port your website listens`, settings[0]);
}

/** The words of a line as a shell takes them apart: what stands in quotation marks is one. */
export const wordsIn = (line: string): string[] =>
    [...line.replace(/\\\r?\n/g, " ").matchAll(/(?:[^\s"']+|"(?:[^"\\]|\\.)*"|'[^']*')+/g)].map(([word]) => word.replace(/"((?:[^"\\]|\\.)*)"|'([^']*)'/g, (_all, double?: string, single?: string) => double?.replace(/\\(["\\$`])/g, "$1") ?? single ?? ""));

/** The commands of a script, one to a line. */
const commandsOf = (script: string): string[] => script.replace(/\\\r?\n\s*/g, " ").split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "" && !line.startsWith("#"));

/** Which command of a script starts the website: one that is known to, and otherwise the last one. */
export function websiteIn(script: string): string {
    const all = commandsOf(script).map((line) => line.replace(/^(?:exec\s+)?(?:\w+=\S*\s+)*(?:exec\s+)?/, ""));
    return all.filter((line) => serverOf(line) !== undefined && !/\b(?:celery|sidekiq|migrate|db:|collectstatic)\b/.test(line)).at(-1) ?? all.at(-1) ?? "";
}

/** How a website is started by some words, and where it listens then. exposed is the port that its container is said to have, and 0 where nothing is said. */
export function startOf(words: string[], folder: Folder, exposed: number): Start | Not {
    const all = (A_SHELL.test(words[0] ?? "") && words[1] === "-c" ? (words[2] ?? "").split(/\s+/) : words).join(" ");
    const starts = all.slice(startsAt(all)).trim() || all;
    const its = whereOf(starts, folder, exposed, false, all);
    return "whyNot" in its ? its : { ...its, starts };
}

/** all is what is done before that as well: a setting may be made there. */
function whereOf(starts: string, folder: Folder, exposed: number, isInScript = false, all = starts): Omit<Start, "starts"> | Not {
    const server = serverOf(starts) ?? (/ \.NET\b/.test(folder.kind) ? serverOf("dotnet") : undefined);
    // Thruster stands in front of the server that such a file is for.
    const named = /\bthrust\b/.test(starts) ? undefined : FROM_A_FILE.exec(starts)?.[1] ?? /\buwsgi\s+([\w./-]+\.ini)\b/.exec(starts)?.[1];
    const file = named ?? server?.file ?? "";
    const settings = file === "" ? "" : folder.read(file);
    if (SPEAKS_HTTPS.test(starts)) {
        return SPEAKS_ITSELF;
    }
    if (/(?:^|[/\s"'])uwsgi(?=\s|["']|$)/.test(starts) && !/(?:--|^\s*)http(?:-socket)?[\s=]/m.test(`${starts}\n${settings ?? ""}`)) {
        return not("your website speaks uWSGI with the web server in front of it, and Cantic Maze understands HTTP alone", 'Have it speak HTTP: uWSGI does with "http-socket" in the place of "socket", and nginx with "proxy_pass http://…" in the place of "uwsgi_pass". Then run this again.');
    }
    if (/\bunix:|--(?:uds|fd)[\s=]/.test(starts)) {
        return not("your website listens at a file in the place of a port", AT_A_FILE);
    }
    const [, believed = ""] = /--forwarded-allow-ips[\s=]+["']?([^\s"']+)/.exec(starts) ?? [];
    if (believed !== "" && !believed.split(",").some((one) => /^(?:\*|127\.0\.0\.1|::1|localhost)$|\//.test(one))) {
        return not(`it believes only ${believed} who its visitors are, and would hear it from Cantic Maze`, 'Where nobody but your own web server can reach it, --forwarded-allow-ips "*" is as good. Then run this again.');
    }
    const said = portIn(starts.split(/\s+/));
    if (said === 443 || said === 8443) {
        return SPEAKS_ITSELF;
    }
    if (said > 0) {
        return { port: said, flag: [] };
    }
    const names = portNames(all);
    const asked = names.find(({ otherwise }) => otherwise > 0) ?? names[0];
    if (asked !== undefined) {
        // In a script nobody but the script reads that name.
        const port = asked.otherwise || exposed || (server?.port ?? 0);
        return { port: asked.otherwise, flag: isInScript ? flagFor(asked.name, port) : [] };
    }
    if (named !== undefined && settings === null) {
        return not(`what ${file} says is not known here`);
    }
    const inFile = saidIn(settings ?? "", file, server?.port ?? exposed);
    if (inFile !== null) {
        return inFile;
    }
    const script = isInScript ? undefined : starts.split(/\s+/).slice(0, 3).filter((word) => /^[\w./-]+$/.test(word)).map((name) => ({ name, text: folder.read(name) })).find(({ name, text }) => isScript(name, text));
    if (script !== undefined) {
        const within = whereOf(websiteIn(script.text ?? ""), folder, exposed, true);
        return "whyNot" in within || within.flag.length > 0 ? within : fixed(`${script.name} says at which port your website listens`);
    }
    if (/Sinatra/.test(folder.kind) && /\bruby\s/.test(starts)) {
        // It goes by PORT itself, unless its code says otherwise.
        const says = folder.code().find(({ text }) => /\bset\s*\(?\s*:port\s*,\s*\d/.test(text));
        return says === undefined ? { port: 4567, flag: flagFor("PORT", 4567) } : fixed(`${says.name} says at which port your website listens`);
    }
    const byKind = / Java\b/.test(folder.kind) ? inJava(folder) : / \.NET\b/.test(folder.kind) && server !== undefined ? inNet(folder, server) : null;
    if (byKind !== null) {
        return byKind;
    }
    if (server !== undefined && server.settings.length > 0 && !/\bjava\b/.test(starts)) {
        return { port: server.port, flag: flagFor(server.settings[0], server.port) };
    }
    // What a server listens at that is known, and has no setting for it, is no matter of the website's own code.
    const read = server === undefined ? folder.code().filter(({ name }) => !/\.(?:json|ya?ml|properties)$/.test(name)).map(({ text }) => readIn(text)).filter((one) => one !== null) : [];
    const own = read.find(({ name }) => name === "PORT") ?? read[0];
    return own === undefined ? fixed("it cannot be told whether your website can be given another port to listen at") : { port: own.otherwise || exposed, flag: flagFor(own.name, own.otherwise || exposed) };
}
