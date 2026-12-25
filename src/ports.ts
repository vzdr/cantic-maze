// The port that a website in another language listens at: where it is said, and how it is given another one when something else takes its place there (keep.ts).

/** A server that websites run on. */
export interface Server {
    program: RegExp;
    /** Where it listens where nothing says it. */
    port: number;
    /** The settings that it is told its port by, the usual one first. Empty where there is none: PORT is nothing to it then, whatever that says. */
    settings: string[];
    /** The file that it reads its settings from without being told to, and that comes before any of those. */
    file: string;
}

const called = (names: string) => new RegExp(`(?:^|[/\\s"'])(?:${names})(?=\\s|["']|$)`);
/** The first that fits is the one that visitors come to: some of these start another one. */
const SERVERS: Server[] = [
    { program: called("thrust"), port: 80, settings: ["HTTP_PORT"], file: "" },
    { program: /\brails\b.*\bs(?:erver)?\b/, port: 3000, settings: ["PORT"], file: "config/puma.rb" },
    { program: called("puma"), port: 9292, settings: [], file: "config/puma.rb" },
    { program: called("unicorn(?:_rails)?"), port: 8080, settings: [], file: "" },
    { program: called("rackup"), port: 9292, settings: [], file: "" },
    { program: called("gunicorn"), port: 8000, settings: ["PORT"], file: "gunicorn.conf.py" },
    { program: called("uvicorn"), port: 8000, settings: ["UVICORN_PORT"], file: "" },
    { program: called("hypercorn|daphne|waitress-serve"), port: 8000, settings: [], file: "" },
    { program: /\bmanage\.py\b.*\brunserver\b/, port: 8000, settings: [], file: "" },
    { program: /\bflask\b.*\brun\b/, port: 5000, settings: ["FLASK_RUN_PORT"], file: "" },
    { program: /\bstreamlit\b.*\brun\b/, port: 8501, settings: ["STREAMLIT_SERVER_PORT"], file: ".streamlit/config.toml" },
    { program: called("java"), port: 8080, settings: ["SERVER_PORT", "QUARKUS_HTTP_PORT", "MICRONAUT_SERVER_PORT"], file: "" },
    { program: called("dotnet"), port: 8080, settings: ["ASPNETCORE_HTTP_PORTS", "HTTP_PORTS"], file: "" },
];
export const serverOf = (command: string): Server | undefined => SERVERS.find(({ program }) => program.test(command));

/** Between two words: something blank in a line, and this where they are taken together to be looked through. */
const [GAP, BETWEEN] = ["[\\s\\0]", "\0"];
/**
 * Where a port is said among the words of a command, and not just any number: after an address of this machine, or after a word that says what comes next. The port of
 * something else is none of these, such as a database's: --db-port=5432, db:5432.
 */
const ITS_OWN = "(?:(?:http|server|web|listen|bind|app|site|xmlrpc|quarkus|micronaut)[-_.])*port";
const PORT_SAID = [
    `(?:^|[\\s\\0"'=/,])(?:0\\.0\\.0\\.0|127\\.0\\.0\\.1|\\[::1?\\]|localhost|[*+])?:`,
    `(?:^|${GAP}|["'])(?:--?(?:p|b|bind|l|listen|addr|address|http|${ITS_OWN})|runserver)(?:${GAP}|=)+`,
    `(?:^|${GAP}|["'])(?:-D|--?)?${ITS_OWN}[=:]\\s*`,
].join("|");
const portsIn = (port: string) => new RegExp(`(${PORT_SAID})(${port})(?![\\d.])`, "gi");

/** Where the words begin that start the website itself: behind whatever is done first, and behind a program that waits for something or looks after others. */
export function startsAt(text: string): number {
    const before = [...text.matchAll(/(?:[\s\0"']--|&&|\|\||;)(?=[\s\0]|$)/g)].at(-1);
    return before === undefined ? 0 : before.index + before[0].length;
}

/** The words that start a website, with another port in the place of the one that is taken here. Whoever has said which port that is means every word that is that number. */
export function withPort(command: string[], from: number, to: number, isGiven = false): string[] {
    const text = command.join(BETWEEN);
    const at = startsAt(text);
    const its = text.slice(at).replace(portsIn(String(from)), (_all, lead: string) => `${lead}${to}`);
    const given = isGiven ? its.replace(new RegExp(`(^|\\0)${from}(?=\\0|$)`, "g"), (_all, lead: string) => `${lead}${to}`) : its;
    return `${text.slice(0, at)}${given}`.split(BETWEEN);
}

/** The port that a command says its website is to listen at, or 0 where it says none. */
export function portIn(command: string[]): number {
    const text = command.join(BETWEEN);
    return Number([...text.slice(startsAt(text)).matchAll(portsIn("\\d{2,5}"))][0]?.[2] ?? 0);
}

/** The names that a shell is to put a port in for, in a command or a script, and what stands there where nothing says it: "$PORT", "${HTTP_PORT:-8080}". */
export const portNames = (command: string): { name: string; otherwise: number }[] =>
    [...command.matchAll(/\$\{?([A-Z][A-Z0-9_]*PORT|PORT)\b(?::?-(\d{2,5})\b)?/g)].map(([, name, otherwise]) => ({ name, otherwise: Number(otherwise ?? 0) })).filter(({ name }) => !OF_ANOTHER.test(name));
/** The port of something that the website itself goes to. */
const OF_ANOTHER = /DB|DATABASE|SQL|PG|POSTGRES|MONGO|REDIS|CACHE|QUEUE|BROKER|AMQP|KAFKA|MAIL|SMTP|SEARCH|METRICS|DEBUG/;

/** What only .NET goes by, whatever its program is called. */
const NETS_OWN = ["ASPNETCORE_URLS", "ASPNETCORE_HTTP_PORTS", "DOTNET_URLS", "DOTNET_HTTP_PORTS"];

/** The port that a website listens at by a setting that what it is built with goes by, before it would ask PORT, or 0 where there is none. */
export function portSet(env: NodeJS.ProcessEnv, command: string[]): number {
    const started = command.join(" ");
    const [named] = portNames(started).map(({ name, otherwise }) => Number(env[name]) || otherwise).filter((port) => port > 0);
    if (named !== undefined) {
        return named;
    }
    const its = [...NETS_OWN, ...(serverOf(started)?.settings ?? [])].filter((name) => name !== "PORT").map((name) => env[name] ?? "").filter((value) => value !== "");
    return its.map((value) => Number(/^\s*(\d{2,5})\b/.exec(value)?.[1] ?? 0) || portIn(value.split(/[;,\s]+/))).find((port) => port > 0) ?? 0;
}

/** Names under which a website is told where it listens itself. With any other word before it a port is somebody else's: of a database, or of a service beside this one. */
const SAYS_WHERE = /^(?:PORT|ADDR|ADDRESS|(?:ASPNETCORE_|DOTNET_)?(?:URLS|HTTP_PORTS)|[A-Z]+_CMD_ARGS|ROCKET_PORT|(?:\w+_)?(?:(?:HTTP|WEB|SERVER|APP|LISTEN|BIND|RUN)_PORT|(?:HTTP|LISTEN|BIND)(?:_ADDR(?:ESS)?)?|LISTEN|BIND))$/i;
/** Whether another setting says that a name is about another machine: API_PORT beside API_HOST=api. */
function isElsewhere(env: NodeJS.ProcessEnv, name: string): boolean {
    const [, its] = /^(.+?)(?:_HTTP)?_PORT$/i.exec(name) ?? [];
    const said = ["HOST", "HOSTNAME", "SERVICE_HOST", "URL"].map((what) => env[`${its}_${what}`] ?? "");
    return its !== undefined && said.some((one) => one !== "" && !/^(?:0\.0\.0\.0|127\.0\.0\.1|localhost|::1?|\*|\[::1?\])$/.test(one));
}

/** What the website finds set where it runs: whatever said the port that is taken here says the other one. setting is what it is told by, where that is known. */
export function settingsWith(env: NodeJS.ProcessEnv, from: number, to: number, command: string[] = [], setting = "PORT"): NodeJS.ProcessEnv {
    const started = command.join(" ");
    const its: NodeJS.ProcessEnv = { ...env };
    for (const [name, value] of Object.entries(env)) {
        if (value !== undefined && SAYS_WHERE.test(name) && !isElsewhere(env, name)) {
            its[name] = value.trim() === String(from) ? String(to) : value.replace(portsIn(String(from)), (_all, lead: string) => `${lead}${to}`);
        }
    }
    serverOf(started)?.settings.filter((name) => name !== "PORT").forEach((name) => (its[name] ??= String(to)));
    [...portNames(started).map(({ name }) => name), setting].forEach((name) => (its[name] = String(to)));
    return its;
}
