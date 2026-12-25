// A website in another language than JavaScript and PHP, as far as its folder says: what it is written in, how it is started, and who hands it its visitors. What stands in
// front of it (front.ts) is put into its Dockerfile where that can be done with certainty (dockerfile.ts), and into its file of Docker Compose where that has words of its
// own that start it (compose.ts). Otherwise its owner is told what to do, in the words of what is in the folder. This reads; it changes nothing.

import * as fs from "node:fs";
import * as path from "node:path";

import { placedBefore, type Service, servicesIn, wordsOf } from "./compose.js";
import { before, IMAGE, instructionsOf, isIn, type Placed, placedIn, renewedIn, startsIn } from "./dockerfile.js";
import { read } from "./folders.js";
import { serverOf, startsAt } from "./ports.js";
import { type Folder, type Not, type Start, startOf, wordsIn } from "./starts.js";
import { textOf, under, type Yaml, yamlOf } from "./yaml.js";

/** A number that no website has: with it it is tried whether something can be put in at all. */
const NOBODY = `cs_${"0".repeat(32)}`;

/** Where a web server hands the website its visitors: some lines in its settings. */
interface HandsOver {
    file: string;
    isCaddy: boolean;
    /** Where the website is by them, as they say it: "web:8000", "127.0.0.1:3000", "unix:/run/shop.sock". */
    at: string;
    lines: { nth: number; said: string }[];
    /** Where other lines there hand visitors to, which is none of this. */
    others: string[];
    /** Whether the website is told by which name it was asked for. Where it is not, it hears the name that stands in those lines. */
    saysHost: boolean;
}

/** One file that it goes into, and what that says with it in there. */
export interface Put {
    file: string;
    put: (number: string, version: string) => string;
}

export interface Other {
    /** What it is written in, as people call it. */
    kind: string;
    /** The files that it goes into, or is in already. Empty where nothing can be changed with certainty. */
    puts: Put[];
    /** Whether it is in there already. */
    isThere: boolean;
    /** The Dockerfile, where there is one, and why it is not put into that. */
    file: string;
    whyNot: string;
    /** What has to change first, where nothing can stand in front of the website as it is, and what would only be better. */
    first: string;
    better: string;
    /** Other Dockerfiles beside that one. */
    others: string[];
    /** The port that the website listens at, 0 where nobody can say. */
    port: number;
    /** Its place in a file of Docker Compose. */
    compose: { file: string; service: Service; hasWebServer: string } | null;
    /** Where Kubernetes runs it: the file, and the port of its container. */
    kubernetes: { file: string; port: number } | null;
    /** Other places that have words of their own which start the website, and are heard in the place of those above. */
    elsewhere: { where: string; why: string; its: Start | null }[];
    /** What starts it on Heroku and the like. */
    procfile: string;
    handsOver: HandsOver | null;
}

/** What a folder has in it that holds a website in some language, and by which word what it is built with is known in there. */
const LANGUAGES: [language: string, files: RegExp, frameworks: [word: RegExp, name: string][]][] = [
    ["Ruby", /^(?:Gemfile|config\.ru)$/, [[/\brails\b/, "Rails"], [/\bsinatra\b/, "Sinatra"], [/\bhanami\b/, "Hanami"]]],
    ["Python", /^(?:manage\.py|requirements[\w.-]*\.txt|pyproject\.toml|Pipfile|setup\.py|uv\.lock|poetry\.lock)$/, [[/\bdjango\b/i, "Django"], [/\bfastapi\b/i, "FastAPI"], [/\bflask\b/i, "Flask"], [/\bstreamlit\b/i, "Streamlit"]]],
    ["Java", /^(?:pom\.xml|build\.gradle(?:\.kts)?|build\.sbt)$/, [[/spring-?boot/i, "Spring Boot"], [/\bquarkus\b/, "Quarkus"], [/\bmicronaut\b/, "Micronaut"], [/\bplay\b/i, "Play"]]],
    [".NET", /\.(?:csproj|fsproj|vbproj|sln|slnx)$/, []],
    ["Go", /^go\.mod$/, []],
    ["Elixir", /^mix\.exs$/, [[/\bphoenix\b/, "Phoenix"]]],
    ["Rust", /^Cargo\.toml$/, []],
    ["another language", /^(?:deps\.edn|project\.clj|cpanfile|Package\.swift|shard\.yml|stack\.yaml|[\w-]+\.cabal|gleam\.toml|pubspec\.yaml|dune-project)$/, []],
];

const namesIn = (dir: string): string[] => {
    try {
        return fs.readdirSync(dir).sort();
    } catch {
        return [];
    }
};
const entriesIn = (folder: string): fs.Dirent[] => {
    try {
        return fs.readdirSync(folder, { withFileTypes: true }).sort((one, another) => (one.name < another.name ? -1 : 1));
    } catch {
        return [];
    }
};

/** What the website in a folder is written in, or null where that is nothing that is known here. */
function writtenIn(dir: string, names: string[]): string | null {
    for (const [language, files, frameworks] of LANGUAGES) {
        const its = names.filter((name) => files.test(name));
        if (its.length > 0) {
            const said = its.map((name) => read(path.join(dir, name)) ?? "").join("\n");
            const found = names.includes("manage.py") && language === "Python" ? "Django" : frameworks.find(([word]) => word.test(said))?.[1];
            return found === undefined ? `in ${language}` : `in ${language}, on ${found}`;
        }
    }
    return null;
}

/** Code, and what frameworks read their settings from. What is written for whoever runs the website says nothing of how it reads its port. */
const CODE = /\.(?:py|rb|go|java|kt|scala|cs|fs|vb|ex|exs|rs|clj|cr|swift|hs|ml)$|^application[\w-]*\.(?:properties|ya?ml)$|^appsettings[\w.]*\.json$/i;
const NO_CODE = /^(?:node_modules|vendor|venv|env|target|build|dist|bin|obj|tests?|specs?|docs?|examples?)$/i;
const MOST_FILES = 3000;
function codeIn(dir: string): { name: string; text: string }[] {
    const all: { name: string; text: string }[] = [];
    const folders = [""];
    for (let folder = folders.shift(); folder !== undefined && all.length < MOST_FILES; folder = folders.shift()) {
        for (const entry of entriesIn(path.join(dir, folder))) {
            const at = path.join(folder, entry.name);
            if (entry.isDirectory() && !entry.name.startsWith(".") && !NO_CODE.test(entry.name)) {
                folders.push(at);
            } else if (entry.isFile() && CODE.test(entry.name) && all.length < MOST_FILES) {
                all.push({ name: at, text: read(path.join(dir, at)) ?? "" });
            }
        }
    }
    return all;
}

/** What only hands visitors on, or keeps things for the website, and is none itself. */
const NO_WEBSITE = /(?:^|\/)(?:nginx|openresty|caddy|traefik|haproxy|httpd|envoy|postgres|postgis|pgvector|mysql|mariadb|mongo|redis|valkey|memcached|rabbitmq|kafka|zookeeper|elasticsearch|opensearch|minio|mailhog|mailpit|maildev|adminer|pgadmin4?|certbot|cloudflared|meilisearch|typesense|clickhouse-server|prometheus|grafana)(?:[:@-]|$)/i;
const HANDS_ON = /(?:^|\/)(?:nginx|openresty|caddy|traefik|haproxy|httpd|envoy)(?:[:@-]|$)/i;
/** Work that no visitor comes to. */
const A_WORKER = /\b(?:celery|sidekiq|resque|dramatiq|rq|huey|beat|flower|worker|cron|scheduler|migrate|migrations?|qcluster|jobs?|good_job|solid_queue|test|seed)\b/i;

/** Whether what is started by some words, or goes by a name, is such work. What is done before a website starts is no matter. */
const isWorker = (name: string, words: string): boolean => A_WORKER.test(`${name} ${words.slice(startsAt(words))}`);

/** How likely it is that a service is the website that visitors see. */
function likely({ name, build, ports, expose, labels, ...its }: Service): number {
    const words = wordsOf({ name, build, ports, expose, labels, ...its }).join(" ");
    return (
        (ports.length > 0 ? 4 : 0) + (ports.some(({ outside }) => /(?:^|:)(?:80|443)$/.test(outside)) ? 3 : 0) + (expose.length > 0 || labels.some((label) => label.includes("traefik.enable=true")) ? 3 : 0) + (build !== null ? 2 : 0) + (/^(?:web|app|api|site|www|server|backend|django|rails|flask)/i.test(name) ? 2 : 0) + (serverOf(words) !== undefined ? 2 : 0) - (isWorker(name, words) ? 10 : 0)
    );
}

/** The files of Docker Compose in a folder. Those for a live website come first, and those for a developer's own computer are none that matter. */
const composeFiles = (names: string[]): string[] =>
    names.filter((name) => /^(?:docker-)?compose(?:[._-][\w.-]+)?\.ya?ml$/.test(name) && !/(?:^|[._-])(?:dev|develop|development|local|test|tests|testing|ci|e2e|override|debug|example|sample)(?=[._-])/i.test(name)).sort((one, another) => Number(/prod/.test(another)) - Number(/prod/.test(one)));

const A_DOCKERFILE = /^(?:Dockerfile|Containerfile)(?:[._-][\w.-]+)?$|\.dockerfile$/i;
const FOR_SOMETHING_ELSE = /(?:^|[/._-])(?:dev|develop|development|local|test|tests|testing|ci|e2e|worker|celery|nginx|caddy|db|postgres|base|builder|docs|frontend|assets|dockerignore)(?=[/._-]|$)/i;
/** The Dockerfiles of a folder, and of those in it where it has none itself. */
function dockerfilesIn(dir: string, folder = "", depth = 0): string[] {
    const entries = entriesIn(path.join(dir, folder));
    const here = entries.filter((entry) => entry.isFile() && A_DOCKERFILE.test(entry.name) && !/\.dockerignore$/i.test(entry.name)).map(({ name }) => path.join(folder, name));
    if (here.length > 0 || depth === 3) {
        return here;
    }
    return entries.filter((entry) => entry.isDirectory() && (!entry.name.startsWith(".") || entry.name === ".docker") && !/^(?:node_modules|vendor|venv|target|dist|obj|tests?|docs?|examples?)$/i.test(entry.name)).flatMap(({ name }) => dockerfilesIn(dir, path.join(folder, name), depth + 1));
}

/** Which Dockerfile the live website is made from: the one that its file of Docker Compose names, one that says so by its name, or the only one there is. "" where there is none, and null where nobody can say. */
function dockerfileFor(all: string[], named: string[]): string | null {
    const [byCompose, another] = [...new Set(named)].filter((name) => all.includes(name));
    const live = all.filter((name) => /prod/i.test(path.basename(name)));
    const usual = all.filter((name) => !FOR_SOMETHING_ELSE.test(name));
    if (byCompose !== undefined && another === undefined) {
        return byCompose;
    }
    const [first = "", second] = live.length > 0 ? live : usual.length > 0 ? usual : all;
    return second === undefined ? first : (usual.find((name) => /^(?:Dockerfile|Containerfile)$/.test(name)) ?? null);
}

/** Looks for the lines in which a web server hands the website its visitors: in the folder itself, and where such files usually lie. */
function handedOverIn(dir: string, names: string[], isIts: (at: string) => boolean): HandsOver | null {
    const files = ["", ...names.filter((name) => /^(?:nginx|deploy|deployment|docker|conf|config|caddy|proxy|infra|ops|etc|\.docker)$/i.test(name))].flatMap((folder) =>
        namesIn(path.join(dir, folder)).flatMap((name) => {
            const at = path.join(folder, name);
            const inside = /^(?:nginx|conf\.d|sites-available|sites-enabled|templates|caddy)$/i.test(name) && folder !== "" ? namesIn(path.join(dir, at)).map((one) => path.join(at, one)) : [];
            return [at, ...inside];
        }),
    );
    const found: (HandsOver & { isFirst: boolean })[] = [];
    for (const file of files.filter((name) => /(?:\.conf|\.conf\.template|nginx[^/\\]*|Caddyfile[^/\\]*)$/i.test(name)).slice(0, 200)) {
        const text = read(path.join(dir, file)) ?? "";
        const isCaddy = /Caddyfile/i.test(file);
        // A group of servers has a name of its own, which the lines that hand somebody over go by.
        const groups = new Set([...text.matchAll(/^\s*upstream\s+([\w.-]+)\s*\{/gm)].map(([, name]) => name));
        let location = "";
        text.split("\n").forEach((line, nth) => {
            const said = line.trim();
            location = /^location\s+([^{]+)/.exec(said)?.[1].trim() ?? location;
            const at = isCaddy ? /^reverse_proxy\s+(?:\/\S*\s+|\*\s+)?(?:https?:\/\/)?([\w.-]*:\d+|unix\/\S+)\s*\{?$/.exec(said)?.[1] : (/(?:^|[{;]\s*)proxy_pass\s+https?:\/\/(unix:[^:;]+|[\w.-]+(?::\d+)?)/.exec(said)?.[1] ?? /^server\s+(unix:[^\s;]+|[\w.-]+:\d+)[^;]*;/.exec(said)?.[1]);
            if (at === undefined || groups.has(at)) {
                return;
            }
            const known = found.find((one) => one.file === file && one.at === at);
            const isFirst = location === "/" || said.startsWith("server");
            if (known !== undefined) {
                known.lines.push({ nth: nth + 1, said });
                known.isFirst ||= isFirst;
            } else {
                found.push({ file, isCaddy, at: at.replace(/^:/, "localhost:").replace(/^unix\//, "unix:"), lines: [{ nth: nth + 1, said }], saysHost: isCaddy || groups.size > 0 || /^\s*(?:proxy_set_header\s+Host\s|include\s+\S*proxy)/im.test(text), others: [], isFirst });
            }
        });
    }
    const its = found.find(({ at }) => isIts(at)) ?? found.find(({ isFirst }) => isFirst) ?? found[0];
    return its === undefined ? null : { ...its, others: found.filter((one) => one !== its && one.file === its.file).map(({ at }) => at) };
}

/** The containers that Kubernetes runs by the files of a folder, and that visitors come to: with the port of each, and the words that start it there, if there are any. */
function podsIn(dir: string, names: string[]): { file: string; port: number; words: string[]; by: string }[] {
    const folders = names.filter((name) => /^(?:k8s|kubernetes|kube|manifests|deploy|deployment|helm|charts?)$/i.test(name));
    const files = [...names, ...folders.flatMap((folder) => [folder, path.join(folder, "base")].flatMap((at) => namesIn(path.join(dir, at)).map((name) => path.join(at, name))))].filter((name) => /\.ya?ml$/.test(name));
    return files.flatMap((file) =>
        (read(path.join(dir, file)) ?? "").split(/^---.*$/m).flatMap((part) => {
            const yaml = /^kind:\s*(?:Deployment|StatefulSet|DaemonSet)\b/m.test(part) ? yamlOf(part) : null;
            const containers = under(yaml ?? undefined, "spec", "template", "spec", "containers");
            return (containers?.kind === "list" ? containers.items : []).flatMap((one) => {
                const ports = under(one, "ports");
                const port = Number(textOf(under(ports?.kind === "list" ? ports.items[0] : undefined, "containerPort")));
                const words = ["command", "args"].flatMap((name) => listOf(under(one, name)));
                return port > 0 && !isWorker("", words.join(" ")) && !NO_WEBSITE.test(textOf(under(one, "image"))) ? [{ file, port, words, by: under(one, "command") === undefined ? "args" : "command" }] : [];
            });
        }),
    );
}

/** Files of hosts and of Kubernetes that may have words of their own for what starts the website. */
function startedElsewhere(dir: string, names: string[]): { where: string; words: string }[] {
    const said = (name: string) => (names.includes(name) ? (read(path.join(dir, name)) ?? "") : "");
    const found: { where: string; words: string }[] = [];
    const processes = /^\[processes\][ \t]*\r?\n((?:(?!\[).*\n?)*)/m.exec(said("fly.toml"))?.[1] ?? "";
    for (const [, name, words] of processes.matchAll(/^\s*([\w-]+)\s*=\s*["'](.*)["']\s*$/gm)) {
        found.push({ where: `fly.toml, under [processes], at "${name}"`, words });
    }
    for (const [file, key] of [["render.yaml", "dockerCommand"], ["railway.toml", "startCommand"], ["railway.json", "startCommand"]]) {
        const [, words] = new RegExp(`["']?${key}["']?\\s*[:=]\\s*["']?([^"'\\n]+)["']?`).exec(said(file)) ?? [];
        if (words !== undefined) {
            found.push({ where: `${file}, at "${key}"`, words });
        }
    }
    const heroku = textOf(under(yamlOf(said("heroku.yml")) ?? undefined, "run", "web"));
    if (heroku !== "") {
        found.push({ where: 'heroku.yml, at "web"', words: heroku });
    }
    return [...found, ...podsIn(dir, names).filter(({ words }) => words.length > 0).map(({ file, by, words }) => ({ where: `${file}, at "${by}"`, words: words.join(" ") }))];
}
const listOf = (yaml: Yaml | undefined): string[] => (yaml?.kind === "list" ? yaml.items.map(textOf) : []);

/** What is in a folder of a website in another language. isAny is whether that is so whatever is in it, by its owner's word. Null where it is nothing that is known. */
export function otherIn(dir: string, isAny = false, dockerfile = ""): Other | null {
    const names = namesIn(dir);
    const written = writtenIn(dir, names);
    const composed = composeFiles(names).flatMap((file) => {
        const text = read(path.join(dir, file)) ?? "";
        const services = servicesIn(text);
        return services === null ? [] : [{ file, text, services: services.filter(({ image }) => !NO_WEBSITE.test(image)), hasWebServer: services.find(({ image, build }) => HANDS_ON.test(image) && !/traefik/i.test(image) && build === null)?.name ?? "" }];
    });
    const websiteOf = (services: Service[]) => [...services].sort((one, another) => likely(another) - likely(one))[0] as Service | undefined;
    const madeFrom = ({ build }: Service): string => (build === null || build.dockerfile === "" ? "" : path.join(build.context, build.dockerfile));
    const all = dockerfilesIn(dir);
    const websites = composed.map(({ services }) => websiteOf(services)).filter((one) => one !== undefined);
    const file = dockerfile !== "" ? path.normalize(dockerfile) : dockerfileFor(all, websites.map(madeFrom));
    if (written === null && composed.length === 0 && all.length === 0 && !isAny) {
        return null;
    }
    const kind = written ?? (all.length > 0 || composed.length > 0 ? "that runs in a container" : "in another language");
    const text = file === null || file === "" ? "" : (read(path.join(dir, file)) ?? "");
    const its = file === null || file === "" ? dir : path.dirname(path.join(dir, file));
    let code: { name: string; text: string }[] | undefined;
    const folder: Folder = {
        // A website may lie in a folder of its own beside others, with its Dockerfile.
        kind: (its === dir ? null : writtenIn(its, namesIn(its))) ?? kind,
        read: (name) => [its, dir].map((at) => ["", "bin", "docker", "scripts"].map((within) => read(path.join(at, within, name.replace(/^(?:\.\/|\/(?:app|rails|code|src|srv|opt|home\/\w+|usr\/src\/app|usr\/local\/bin|usr\/bin)?\/?)/, "")))).find((one) => one !== null)).find((one) => one !== undefined) ?? null,
        code: () => (code ??= codeIn(its)),
    };
    const isOurs = (one: Service): boolean => file !== null && file !== "" && madeFrom(one) === file;
    const targets = new Set(composed.flatMap(({ services }) => services.filter((one) => isOurs(one) && likely(one) > 0).map(({ build }) => build?.target ?? "")));
    const target = targets.size === 1 ? [...targets][0] : "";
    const isInIt = isIn(text);
    const placed: Placed | Not =
        file === null ? { whyNot: `there are several (${all.join(", ")}). Say which one your website is made from: --dockerfile ${all[0]}` } : text === "" ? { whyNot: "" } : targets.size > 1 ? { whyNot: `your files of Docker Compose make different parts of it (${[...targets].map((one) => one || "the last").join(", ")})` } : placedIn(text, NOBODY, "0", folder, target);
    const isPut = isInIt || "text" in placed;
    const puts: Put[] = !isPut || file === null ? [] : [{ file, put: (number, version) => (isInIt ? renewedIn(text, number, version) : (placedIn(text, NOBODY, version, folder, target) as Placed).text.replaceAll(NOBODY, number)) }];
    const elsewhere: Other["elsewhere"] = [];
    for (const one of isPut ? composed : []) {
        const isInCompose = isIn(one.text);
        for (const service of one.services.filter((it) => isOurs(it) && !isWorker(it.name, wordsOf(it).join(" ")))) {
            const where = `${one.file}, at "${service.name}"`;
            const tried = service.command === undefined || isInCompose ? null : placedBefore(one.text, service, NOBODY, folder);
            const isFirst = "isFirst" in placed && placed.isFirst;
            if (service.hasEntrypoint || (isFirst && service.command !== undefined && !isInIt)) {
                elsewhere.push({ where, why: "it is started with words of its own there", its: null });
            } else if (tried !== null && "text" in tried) {
                // Several services may have words of their own that start the website. The next one goes by what the one before has left.
                one.text = tried.text;
                puts.splice(0, puts.length, ...puts.filter((before) => before.file !== one.file), { file: one.file, put: (number) => tried.text.replaceAll(NOBODY, number) });
            } else if (tried !== null && serverOf(wordsOf(service).join(" ")) !== undefined) {
                elsewhere.push({ where, why: tried.whyNot, its: null });
            }
        }
        if (isInCompose) {
            puts.push({ file: one.file, put: (number, version) => renewedIn(one.text, number, version) });
        }
    }
    for (const { where, words } of isPut ? startedElsewhere(dir, names) : []) {
        const start = startOf(wordsIn(words), folder, 0);
        if (!/cantic-maze/.test(words) && !isWorker(where, words)) {
            elsewhere.push({ where, why: "whyNot" in start ? start.whyNot : "", its: "whyNot" in start ? null : { ...start, starts: words } });
        }
    }
    const [first] = composed;
    const website = first === undefined ? undefined : websiteOf(first.services);
    const label = website?.labels.map((one) => Number(/^traefik\..*loadbalancer\.server\.port=(\d+)$/.exec(one)?.[1] ?? 0)).find((one) => one > 0) ?? 0;
    const web = (read(path.join(dir, "Procfile")) ?? "").match(/^web:\s*(.+)$/m)?.[1].trim() ?? "";
    const started = web === "" ? null : startOf(wordsIn(web), folder, 0);
    const inside = website === undefined ? 0 : website.ports[0]?.inside || website.expose[0] || label;
    const known = ("port" in placed ? placed.port : 0) || inside || (started !== null && "port" in started ? started.port : 0);
    const handsOver = handedOverIn(dir, names, (at) => at === `${website?.name}:${inside}` || at.split(":")[0] === website?.name || (known > 0 && at.endsWith(`:${known}`)));
    const exposed = instructionsOf(text).find(({ word }) => word === "EXPOSE")?.said;
    const [pod] = podsIn(dir, names);
    return {
        kind,
        puts,
        isThere: isInIt || /cantic-maze/.test(web) || composed.some((one) => /cantic-maze/.test(one.text)),
        file: file ?? all[0],
        whyNot: isPut ? "" : "whyNot" in placed ? placed.whyNot : "",
        first: isPut || !("whyNot" in placed) ? "" : (placed.first ?? ""),
        better: isPut || !("whyNot" in placed) ? "" : (placed.better ?? ""),
        others: all.filter((one) => one !== file),
        port: known || (pod?.port ?? 0) || Number(/:(\d+)$/.exec(handsOver?.at ?? "")?.[1] ?? 0) || Number.parseInt(exposed ?? "0", 10) || 0,
        compose: first === undefined || website === undefined ? null : { file: first.file, service: website, hasWebServer: first.hasWebServer },
        kubernetes: pod === undefined ? null : { file: pod.file, port: pod.port },
        elsewhere,
        procfile: web,
        handsOver,
    };
}

/** What stands before the words that start a website from a Procfile, or a file of a host: in their place, after whatever is done first there. */
function lineWith(words: string, its: Start, program: string, number: string): string | null {
    const at = startsIn(words);
    // Where another folder is gone to first, the plugin still lies in this one.
    const [folder, another] = [...words.slice(0, Math.max(at, 0)).matchAll(/\bcd\s+([^\s;&]+)/g)].map(([, one]) => one);
    const back = folder === undefined || program.startsWith("/") ? "" : another !== undefined || /^[/~$]|\.\./.test(folder) ? "$HOME/" : "../".repeat(folder.split("/").filter((one) => one !== "" && one !== ".").length);
    return at < 0 ? null : `${words.slice(0, at)}${[`${back}${program}`, ...before(number, its).slice(1)].join(" ")} ${words.slice(at)}`;
}

/** What is left where it was put into the files here: other places that start the website in words of their own. */
export const alsoAt = ({ elsewhere }: Other, number: string): string[] =>
    elsewhere.map(({ where, why, its }) => {
        const line = its === null ? null : lineWith(its.starts, its, "/maze/cantic-maze", number);
        return line === null
            ? `If your live website is started from ${where}: ${why === "" ? "it has words of its own there" : why}, so nothing would stand in front of it. Have it started with what your Dockerfile says.`
            : `If your live website is started from ${where}: it has words of its own there, and those of your Dockerfile are not heard. Put the same before them:\n       ${line}`;
    });

/** Where a website listens where nobody has said anything, by what it is built with. */
const USUALLY: [kind: RegExp, port: number][] = [[/Django|FastAPI/, 8000], [/Flask/, 5000], [/Streamlit/, 8501], [/Java|Go\b/, 8080], [/\.NET/, 5000], [/Sinatra/, 4567], [/Phoenix/, 4000]];

/** What its owner does where the installer cannot: one step after the other, in the words of what is in the folder. */
export function stepsFor(other: Other, number: string, version: string): string[] {
    const { whyNot, first, better, file, port, compose, kubernetes, procfile, handsOver } = other;
    const image = `${IMAGE}:${version}`;
    const listens = port || (USUALLY.find(([kind]) => kind.test(other.kind))?.[1] ?? 3000);
    const isGuess = port === 0 ? ` ${listens} stands for the port that your website listens at: put yours there.` : "";
    const why = whyNot === "" ? "" : `Your ${file} was left alone, because ${whyNot}.${better === "" ? "" : ` ${better}`}\n     ${better === "" ? "" : "Otherwise do this. "}`;
    /** The lines of a web server that name the website, with another place in them. */
    const hand = (place: string, thenDo: string) => {
        if (handsOver === null) {
            return `Have your web server hand its visitors to that. In nginx it is the line that names your website now:\n       proxy_pass http://${place};${thenDo}`;
        }
        const { file: at, lines, others, isCaddy, saysHost } = handsOver;
        const anew = lines.map(({ nth, said }) => `       line ${nth}: ${said.replace(/(?:https?:\/\/)?(?:unix[:/][^:;\s]+:?|[\w.-]*:\d+|(?<=\/\/)[\w.-]+)/, `${isCaddy || said.startsWith("server") ? "" : "http://"}${place}`)}\n               (now: ${said})`);
        return `In ${at}, have your web server hand its visitors to that:\n${anew.join("\n")}${saysHost ? "" : `\n     and under each of them, so that your website hears the name that it has heard until now:\n       proxy_set_header Host ${handsOver.at.replace(/^unix:.*/, "localhost")};`}${others.length === 0 ? "" : `\n     Lines there that name ${others.join(" or ")} stay as they are, and what they lead to is not guarded by this.`}${thenDo}`;
    };
    if (first !== "") {
        return [`Your ${file} was left alone, because ${whyNot}.\n     ${first}`];
    }
    if (procfile !== "" && file === "" && compose === null) {
        const its = startOf(wordsIn(procfile), { kind: other.kind, read: () => null, code: () => [] }, 0);
        const line = lineWith(procfile, "whyNot" in its ? { port: 5000, flag: ["--port", "PORT:5000"], starts: procfile } : its, "node_modules/.bin/cantic-maze", number);
        return [
            `Your website is started by its Procfile. Give it Node.js beside its own language, which the plugin needs there. On Heroku:\n       heroku buildpacks:add --index 1 heroku/nodejs`,
            `Add the plugin, and commit package.json and package-lock.json:\n       npm install @cantic/maze@${version}`,
            line === null ? `In the Procfile, put this before the command that starts your website itself:\n       node_modules/.bin/cantic-maze ${number} --port PORT:5000 --` : `In the Procfile, have the plugin start your website. It takes its place at the port that the platform gives it:\n       web: ${line}`,
        ];
    }
    if (compose !== null) {
        const { service } = compose;
        const [published] = service.ports;
        const isTraefik = service.labels.some((label) => label.startsWith("traefik."));
        const isBehind = published === undefined;
        const lines = [
            "maze:",
            `  image: ${image}`,
            `  command: ${number} ${service.name}:${published?.inside || listens}`,
            ...(service.networks.length > 0 ? ["  networks:", ...service.networks.map((name) => `    - ${name}`)] : []),
            ...(isBehind ? [] : ["  ports:", ...service.ports.filter(({ inside }) => inside === published.inside).map(({ outside }) => `    - "${outside === "" ? "8080" : outside}:8080"`)]),
            "  restart: unless-stopped",
        ];
        return [
            `${why}In ${compose.file}, add this beside your other services${isBehind ? "" : `, and take the "ports:" out of "${service.name}"`}. It passes every visitor on to your website.${isGuess}\n${lines.map((line) => `       ${line}`).join("\n")}`,
            ...(isTraefik ? [`Move the labels of "${service.name}" that begin with "traefik." to "maze", and let the port in them be 8080.`] : isBehind || compose.hasWebServer !== "" ? [hand("maze:8080", compose.hasWebServer === "" ? "" : `\n     Where "${compose.hasWebServer}" has a "depends_on:", add "- maze" to it.`)] : []),
        ];
    }
    if (kubernetes !== null) {
        return [
            `${why}In ${kubernetes.file}, add this to "containers:", beside your website's own:\n${["- name: maze", `  image: ${image}`, `  args: ["${number}", "localhost:${kubernetes.port}", "--port", "${kubernetes.port === 8080 ? 8081 : 8080}"]`, "  ports:", `    - containerPort: ${kubernetes.port === 8080 ? 8081 : 8080}`].map((line) => `       ${line}`).join("\n")}`,
            `In the Service that leads to your website, let "targetPort:" be ${kubernetes.port === 8080 ? 8081 : 8080}. From then on every visitor comes by it.`,
        ];
    }
    if (file !== "") {
        // It is made into a container, and nothing here says how that one is run.
        return [
            `${why}Start it as a container of its own, in the network of your website's container, and give it the port that that one has for the outside now. Your website's own goes without from then on.${isGuess}\n` +
                `       docker run -d --name cantic-maze --restart unless-stopped --network <that network> -p 80:8080 ${image} ${number} <your website's container>:${listens}`,
        ];
    }
    const own = listens === 8080 ? 8081 : 8080;
    const socket = handsOver?.at.startsWith("unix:") === true ? handsOver.at : "";
    const how = `${number} ${socket || listens} --port ${own} --host 127.0.0.1`;
    const unit = ["[Service]", `ExecStart=$(command -v cantic-maze) ${how}`, "Restart=always", socket === "" ? "DynamicUser=yes" : "User=www-data", "", "[Install]", "WantedBy=multi-user.target"].join("\\n");
    const docker = `       docker run -d --name cantic-maze --restart unless-stopped --network host ${image} ${how}\n     Without Docker, with Node.js 20 or newer:\n`;
    return [
        `${why}Where your website runs, start this beside it. It listens at port ${own} for this machine alone, and passes every visitor on to your website at ${socket || `port ${listens}`}.${socket === "" ? isGuess : ""}\n${socket === "" ? docker : ""}` +
            `       sudo npm install -g @cantic/maze@${version}\n       printf "${unit}\\n" | sudo tee /etc/systemd/system/cantic-maze.service\n       sudo systemctl enable --now cantic-maze`,
        `See that your website answers there, before anybody is sent there:\n       curl -I http://127.0.0.1:${own}`,
        hand(`127.0.0.1:${own}`, handsOver?.isCaddy === true ? "\n     Then: sudo systemctl reload caddy" : "\n     Then: sudo nginx -t && sudo systemctl reload nginx"),
    ];
}
