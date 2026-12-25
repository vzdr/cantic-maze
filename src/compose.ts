// What a file of Docker Compose says of a website: what it is made from, what starts it there in the place of what its image says, and by which ports and networks it is
// reached. Where a service has words of its own that start the website, those of the Dockerfile are never heard, and what stands in front has to come before these.

import { before, startsIn } from "./dockerfile.js";
import { type Folder, type Not, startOf, wordsIn } from "./starts.js";
import { namesOf, textOf, textsOf, under, type Yaml, yamlOf } from "./yaml.js";

export interface Service {
    name: string;
    image: string;
    /** What it is made from: a folder, the Dockerfile in it, and the part of that. Null where it comes made. */
    build: { context: string; dockerfile: string; target: string } | null;
    /** Its own words for what its image starts with, and whether they stand at this service and nowhere else. */
    command: Yaml | undefined;
    isOwnCommand: boolean;
    hasEntrypoint: boolean;
    /** What it is reached at from outside, as it is written, and the port inside that this leads to. */
    ports: { outside: string; inside: number }[];
    expose: number[];
    networks: string[];
    labels: string[];
}

/** A port that may be a setting with a number for where that is not set: "${PORT:-8000}". */
const numberIn = (said: string): number => Number(/(\d+)\D*$/.exec(said)?.[1] ?? 0);

function portOf(one: Yaml): Service["ports"][number] {
    if (one.kind === "map") {
        const [host, published, target] = ["host_ip", "published", "target"].map((name) => textOf(under(one, name)));
        return { outside: [host, published].filter(Boolean).join(":"), inside: numberIn(target) };
    }
    const [, outside = "", inside = ""] = /^(?:(.*):)?(\$\{[^}]*\}|[\d-]+)(?:\/\w+)?$/.exec(textOf(one).trim()) ?? [];
    return { outside, inside: numberIn(inside) };
}

/** Each service of a file, or null where the file cannot be read. */
export function servicesIn(text: string): Service[] | null {
    const services = under(yamlOf(text) ?? undefined, "services");
    if (services?.kind !== "map") {
        return null;
    }
    return services.entries.map(([name, its, at], nth) => {
        const build = under(its, "build");
        const command = under(its, "command");
        const from = command === undefined ? 0 : command.kind === "map" ? 0 : command.from;
        const labels = under(its, "labels");
        const ports = under(its, "ports");
        return {
            name,
            image: textOf(under(its, "image")),
            build: build === undefined ? null : { context: textOf(build) || textOf(under(build, "context")) || ".", dockerfile: textOf(under(build, "dockerfile")) || (under(build, "dockerfile_inline") === undefined ? "Dockerfile" : ""), target: textOf(under(build, "target")) },
            command: command === undefined || (command.kind === "text" && command.text.trim() === "") ? undefined : command,
            isOwnCommand: from > at && from < (services.entries[nth + 1]?.[2] ?? text.length),
            hasEntrypoint: under(its, "entrypoint") !== undefined,
            ports: ports?.kind === "list" ? ports.items.map(portOf) : [],
            expose: textsOf(under(its, "expose")).map(numberIn),
            networks: namesOf(under(its, "networks")),
            labels: labels?.kind === "map" ? labels.entries.map(([key, value]) => `${key}=${textOf(value)}`) : textsOf(labels),
        };
    });
}

const isText = (yaml: Yaml): yaml is Yaml & { kind: "text" } => yaml.kind === "text";

/** The words that a service is started with. */
export const wordsOf = ({ command }: Service): string[] => (command === undefined ? [] : isText(command) ? wordsIn(command.text) : textsOf(command));

/** Puts it before the words that a service is started with, or says why not. */
export function placedBefore(text: string, service: Service, number: string, folder: Folder): { text: string } | Not {
    const { command, isOwnCommand } = service;
    if (command === undefined || command.kind === "map" || !isOwnCommand) {
        return { whyNot: "its words stand in more than one place" };
    }
    const its = startOf(wordsOf(service), folder, service.ports[0]?.inside ?? service.expose[0] ?? 0);
    if ("whyNot" in its) {
        return its;
    }
    const words = before(number, its);
    let put = `${words.join(" ")} `;
    if (command.kind === "list") {
        const blank = " ".repeat(command.from - (text.lastIndexOf("\n", command.from - 1) + 1));
        put = command.isFlow ? `${words.map((word) => JSON.stringify(word)).join(", ")}, ` : words.map((word) => `- ${word === "--" ? '"--"' : word}\n${blank}`).join("");
    } else if (startsIn(command.text) < 0 && !/^\S*sh\s+-c\s/.test(command.text)) {
        return { whyNot: "what starts it is more than one command" };
    }
    const anew = text.slice(0, command.from) + put + text.slice(command.from);
    // It is read once more, to see that nothing else has become of it.
    const again = servicesIn(anew)?.find(({ name }) => name === service.name);
    return again !== undefined && wordsOf(again).join(" ") === [...words, ...wordsOf(service)].join(" ") ? { text: anew } : { whyNot: "it is written in a way that is not known here" };
}
