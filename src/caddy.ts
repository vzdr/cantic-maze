// What Caddy does for one website on this machine, and its Caddyfile with the plugin in between (webserver.ts).
//
// Caddy hands a website over with "reverse_proxy". It could be given two places there, and take the second where the first does not answer. But until version 2.11 a form that came to
// nobody was lost by that: Caddy has thrown away what somebody typed by the time that it tries again. So it does not try. It looks whether a sign is there that the plugin puts up
// while it listens (front.ts), and goes by that. Only what stands in the website's own block is read. What comes from elsewhere, such as a snippet that others use too, is left alone.

import { isSamePlace, type Place, placeSaid } from "./place.js";
import { type Door, editsIn, type Handing, type Not, type Part, placeOf, reading, signOf, Unreadable, whoseAlready, whoseElse } from "./webserver.js";

/** One line, with what is in the block that it opens. */
interface Line extends Part {
    words: string[];
    inner?: Line[];
    /** Where its block begins, behind the {. */
    opens?: number;
}

/** The lines of a Caddyfile, each with its block. */
function linesIn(text: string, file: string): Line[] {
    let at = 0;
    /** The words up to the end of a line. A backslash at the end has it go on. */
    const words = (): { all: string[]; from: number; to: number } => {
        const all: string[] = [];
        let [from, to] = [at, at];
        while (at < text.length && text[at] !== "\n") {
            const one = text[at];
            if (/\s/.test(one)) {
                at++;
            } else if (one === "\\" && /^\\[ \t\r]*\n/.test(text.slice(at, at + 80))) {
                at = text.indexOf("\n", at) + 1;
            } else if (one === "#") {
                at = text.indexOf("\n", at) < 0 ? text.length : text.indexOf("\n", at);
            } else {
                from = all.length === 0 ? at : from;
                all.push(word());
                to = at;
            }
        }
        at++;
        return { all, from, to };
    };
    const word = (): string => {
        const quote = text[at];
        if (quote === '"' || quote === "`") {
            let said = "";
            for (at++; at < text.length && text[at] !== quote; at++) {
                at += quote === '"' && text[at] === "\\" && text[at + 1] === '"' ? 1 : 0;
                said += text[at];
            }
            at++;
            return said;
        }
        const from = at;
        while (at < text.length && !/\s/.test(text[at])) {
            at++;
        }
        const said = text.slice(from, at);
        if (/^<<\w/.test(said)) {
            throw new Unreadable(`${file} has a text over several lines in it that is not read here (${said})`);
        }
        return said;
    };
    const block = (isInside: boolean): Line[] => {
        const all: Line[] = [];
        for (;;) {
            if (at >= text.length) {
                if (isInside) {
                    throw new Unreadable(`${file} is not written as Caddy has it`);
                }
                return all;
            }
            const { all: said, from, to } = words();
            if (said.length === 0) {
                continue;
            }
            if (said[0] === "}") {
                if (!isInside) {
                    throw new Unreadable(`${file} is not written as Caddy has it`);
                }
                return all;
            }
            if (said.at(-1) !== "{") {
                all.push({ words: said, file, from, to });
                continue;
            }
            const inner = block(true);
            all.push({ words: said.slice(0, -1), file, from, to, inner, opens: to });
        }
    };
    return block(false);
}

/** A website's block: at which addresses it is asked, and what stands in it. */
interface Site {
    its: Line | null;
    addresses: string[];
    inner: Line[];
}

/** The websites in a Caddyfile. One that has only a single website may do without the braces around it. */
function sitesIn(lines: Line[]): Site[] {
    const addresses = (words: string[]) => words.map((word) => word.replace(/,$/, "")).filter((word) => word !== "");
    const all: Site[] = [];
    let before: string[] = [];
    for (const [nth, line] of lines.entries()) {
        const [first = ""] = line.words;
        if (line.inner === undefined && first !== "import") {
            // Addresses may go on over several lines, with a comma at the end of each.
            before = [...before, ...addresses(line.words)];
            if (!line.words.at(-1)?.endsWith(",")) {
                return [...all, { its: null, addresses: before, inner: lines.slice(nth + 1) }];
            }
        } else if (line.inner !== undefined && (line.words.length > 0 || before.length > 0) && !/^&?\(/.test(first)) {
            all.push({ its: line, addresses: [...before, ...addresses(line.words)], inner: line.inner });
            before = [];
        }
    }
    return all;
}

/** An address of a website in there, as it is asked for: "shop.com", "https://*.shop.com", "http://shop.com:8080", ":443". */
function addressOf(said: string): { host: string; door: Door } | null {
    const [, scheme = "", host = "", port = ""] = /^(?:(https?):\/\/)?([^/:{}]*)(?::(\d+))?(?:\/\*?)?$/.exec(said.toLowerCase()) ?? [];
    if (scheme === "" && host === "" && port === "") {
        return null;
    }
    // Without a word on it Caddy speaks HTTPS, but for a port that says otherwise.
    const isTls = scheme === "https" || (scheme === "" && port !== "80" && host !== "");
    return { host, door: { host: "127.0.0.1", port: Number(port) || (isTls || (scheme === "" && port === "") ? 443 : 80), isTls, saysWho: false } };
}

/** How well a host there means the one that is looked for. */
const meant = (said: string, host: string): number => (said === host ? 3 : said.startsWith("*.") && host.endsWith(said.slice(1)) && !host.slice(0, -said.length + 1).includes(".") ? 2 : said === "" ? 1 : 0);

/** Lines with whatever they are in, from the outermost on. */
function* within(all: Line[], around: Line[]): Generator<{ its: Line; around: Line[] }> {
    for (const its of all) {
        yield { its, around };
        yield* within(its.inner ?? [], [...around, its]);
    }
}

/** Blocks that only put things in order, and mean every address where they do not say which. */
const IN_ORDER = new Set(["handle", "route"]);
const isMatcher = (word: string | undefined): boolean => word !== undefined && /^(?:@|\/|\*$)/.test(word);

/** What names that begin with an @ mean in a website's block, where each says no more than which hosts it is for: one block for all names under a domain is written like that. */
function hostsMeant(inner: Line[]): Map<string, string[]> {
    const all = new Map<string, string[]>();
    for (const { words, inner: block } of inner.filter((line) => line.words[0].startsWith("@"))) {
        const said = block === undefined ? [words.slice(1)] : block.map((line) => line.words);
        if (said.length === 1 && said[0][0] === "host") {
            all.set(words[0], said[0].slice(1).map((name) => name.toLowerCase()));
        }
    }
    return all;
}

/** Whoever comes at the moment in which the plugin ends all of a sudden waits for the next one. It is there within a second or two. */
const WAITS = "lb_try_duration 5s";
/**
 * But what the website was asked and has hung up on is not asked again: Caddy would go on with that for as long as it waits. This is what it may ask again beside whatever never got there, and nobody asks by that
 * method. Caddy knows it since 2.6.
 */
const ASKS_ONCE = "lb_retry_match method NEVER";
/** By these an owner says themselves when it asks again. Where one of them stands, neither of the two above is added. */
const ASKS_AGAIN = ["lb_try_duration", "lb_retries", "lb_retry_match"];
/** Where Caddy itself sees to it that a website is well, it asks a place for that which has to stand in the settings as it is. */
const isChecked = ({ inner = [] }: Line): boolean => inner.some(({ words }) => /^health_(?:uri|path|port|upstream)$/.test(words[0]));
/**
 * So there it has both places, and takes the first that is there. One that was not there a moment ago is left out for the blink of an eye, and whoever came waits for no longer than that. The same goes for
 * one that hangs up, so the plugin does not (leavesOut).
 */
const TAKES_THE_FIRST: [name: string, value: string, isOurs: boolean][] = [["lb_policy", "first", true], ["lb_try_duration", "2s", false], ["lb_try_interval", "10ms", false], ["fail_duration", "200ms", true]];

/** A place as Caddy has it where it is only known once somebody comes: with its port. */
const dialled = (place: Place): string => (place.socketPath !== undefined ? `unix/${place.socketPath}` : placeSaid(place).replace("http://", ""));

/** Where Caddy sends visitors at this moment whenever the plugin at a port is not there, by what it says that it goes by. Nothing where that is not to be seen. */
export const spareIn = (goesBy: unknown, port: number): (Place | null)[] =>
    [...JSON.stringify(goesBy ?? null).matchAll(new RegExp(`(?:"cantic_maze_${port}(?:_\\d+)?":|"dial":"127\\.0\\.0\\.1:${port}"\\},\\{"dial":)"([^"]+)"`, "g"))]
        .map(([, said]) => placeOf("http", said.replace(/^unix\/+/, "unix:/").replace(/^:/, "localhost:")))
        .filter((place) => !isSamePlace(place, placeOf("http", `127.0.0.1:${port}`)));

export interface CaddyFiles {
    /** The Caddyfile that Caddy was started with. */
    main: string;
    read: (file: string) => string | null;
    /** The files that a pattern such as /etc/caddy/sites/* means. */
    files: (pattern: string) => string[];
}

/** What Caddy does for the website at a host, and at a port where that is not 0. */
export const caddyFor = (files: CaddyFiles, host: string, port = 0): Handing | Not => reading(() => find(files, host.toLowerCase(), port));

function find({ main, read, files }: CaddyFiles, host: string, atPort: number): Handing | Not {
    const texts = new Map<string, string>();
    const textOf = (file: string): string => {
        const text = texts.get(file) ?? read(file);
        if (text === null) {
            throw new Unreadable(`${file} cannot be read`);
        }
        texts.set(file, text);
        return text;
    };
    /** The websites of a file, and of those that it imports beside them. */
    const all = (file: string, depth = 0): Site[] => {
        const lines = linesIn(textOf(file), file);
        const imported = lines.filter(({ words }) => words[0] === "import" && /[./*]/.test(words[1] ?? "")).flatMap(({ words }) => files(words[1].startsWith("/") ? words[1] : `${file.slice(0, file.lastIndexOf("/") + 1)}${words[1]}`));
        return [...sitesIn(lines), ...(depth > 8 ? [] : imported.flatMap((one) => all(one, depth + 1)))];
    };
    const sites = all(main);
    const known = sites.flatMap((site) => site.addresses.map((said) => ({ site, address: addressOf(said) }))).filter(({ address }) => address !== null && (atPort === 0 || address.door.port === atPort)) as { site: Site; address: { host: string; door: Door } }[];
    const best = Math.max(0, ...known.map(({ address }) => meant(address.host, host)));
    const chosen = known.filter(({ address }) => best > 0 && meant(address.host, host) === best).sort((one, another) => Number(another.address.door.isTls) - Number(one.address.door.isTls));
    const unread = sites.flatMap((site) => site.addresses).find((said) => said.includes("{"));
    if (chosen.length === 0 && unread !== undefined) {
        return { whyNot: `which websites Caddy knows stands elsewhere (${unread})` };
    }
    if (chosen.length === 0) {
        return { whyNot: `Caddy knows no website by the name ${host}`, isUnknown: true, names: [...new Set(known.map(({ address }) => address.host).filter((name) => name.includes(".")))] };
    }

    // ---- Where it hands them to: what counts for every address, and not only for some.
    const mine = [...new Set(chosen.map(({ site }) => site))];
    const lines = mine.flatMap((site) => {
        const hosts = hostsMeant(site.inner);
        const isForOthers = ({ words }: Line): boolean => words.slice(1).some((word) => hosts.get(word)?.every((name) => meant(name, host) < 2) === true);
        /** The same without a word of a host that this one is. */
        const plain = (line: Line): Line => ({ ...line, words: line.words.filter((word, nth) => nth === 0 || !hosts.has(word)) });
        return [...within(site.inner, site.its === null ? [] : [{ ...site.its, words: [""] }])].filter(({ its, around }) => ![its, ...around].some(isForOthers)).map(({ its, around }) => ({ site, its: plain(its), around: around.map(plain) }));
    });
    const root = lines.find(({ its }) => its.words[0] === "root")?.its.words.at(-1) ?? "";
    const proxies = lines.filter(({ its }) => its.words[0] === "reverse_proxy").map(({ site, its, around }) => {
        const [matcher, ...places] = isMatcher(its.words[1]) ? its.words.slice(1) : ["", ...its.words.slice(1)];
        const further = (its.inner ?? []).filter(({ words }) => words[0] === "to");
        const isForAll = (matcher === "" || matcher === "*") && around.every(({ words }) => words[0] === "" || (IN_ORDER.has(words[0]) && (words.length === 1 || words[1] === "*")));
        return { site, its, isForAll, places: [...places, ...further.flatMap(({ words }) => words.slice(1))], names: further.length === 0 ? its : further[0], isSplit: further.length > 0 && (places.length > 0 || further.length > 1), where: [...around.slice(1).map(({ words }) => words.slice(1).join(" ")), matcher].filter((one) => one !== "").join(" ") || "/" };
    });
    const over = proxies.find(({ isForAll }) => isForAll);
    if (over === undefined) {
        const isPhp = lines.some(({ its }) => its.words[0] === "php_fastcgi" || its.words[0] === "php_server");
        const brought = lines.find(({ its }) => its.words[0] === "import");
        return isPhp
            ? { whyNot: "it runs on PHP, and Caddy hands it over by FastCGI", root, isPhp }
            : proxies.length > 0
              ? { whyNot: `Caddy answers with files for most of it, and hands only some addresses over (${proxies[0].where} to ${proxies[0].places.join(", ")})`, root }
              : brought !== undefined
                ? { whyNot: `what Caddy does for it stands elsewhere (${brought.its.words.join(" ")})` }
                : { whyNot: "Caddy answers with files alone, and there is no program behind it", root, isFiles: true };
    }
    const already = [over.its, over.names].map((line) => whoseAlready(textOf(line.file), line)).find((why) => why !== "");
    if (already !== undefined) {
        return { whyNot: already };
    }
    if (over.places.length !== 1 || over.isSplit) {
        return { whyNot: over.places.length === 0 ? "it says nowhere where Caddy hands it to" : `Caddy shares its visitors out among ${over.places.length} servers (${over.places.join(", ")})` };
    }
    const placeAt = (said: string) => {
        const [, scheme = "http", at = ""] = /^(?:(https?|h2c):\/\/)?(.+)$/.exec(said.replace(/^unix\/+/, "unix:/")) ?? [];
        return /[{}+]|\d-\d+$/.test(at) || scheme !== "http" ? null : placeOf("http", at.replace(/^:/, "localhost:"));
    };
    const place = placeAt(over.places[0]);
    if (place === null || (over.its.inner ?? []).some(({ words, inner = [] }) => words[0] === "transport" && (words[1] !== "http" || inner.some((one) => one.words[0].startsWith("tls"))))) {
        return { whyNot: `where Caddy hands it to is no place that is known here, or it speaks something else than plain HTTP there (${over.places[0]})` };
    }
    const here = proxies.filter((one) => one.places.length === 1 && isSamePlace(placeAt(one.places[0]), place));
    const elses = [...new Set(here.map(({ its }) => its.file))].map((file) => whoseElse(file, textOf(file))).find((why) => why !== "");
    if (elses !== undefined) {
        return { whyNot: elses };
    }

    // An owner who has a page of their own for such moments sees it only where Caddy gets no answer.
    const mayHaveAPage = [...texts.values()].some((text) => /\bhandle_errors\b/.test(text)) || lines.some(({ its }) => its.words[0] === "import" && /[./*]/.test(its.words[1] ?? ""));
    return {
        place: placeSaid(place),
        leavesOut: here.some(({ its }) => isChecked(its)) && !mayHaveAPage,
        doors: chosen.filter(({ site }) => here.some((one) => one.site === site)).map(({ address }) => address.door),
        beside: proxies.filter((one) => !here.includes(one)).map(({ where, places }) => `${where} goes to ${places.join(", ")}`),
        saysWhere: [],
        user: "",
        called: "",
        withMaze(port, name) {
            const edits = editsIn(textOf, name);
            const { folder, file: sign } = signOf(name);
            for (const [nth, { its, names, places }] of here.entries()) {
                const text = textOf(its.file);
                const inner = its.inner ?? [];
                const isSaid = (setting: string): boolean => inner.some(({ words }) => words[0] === setting);
                const isTold = ASKS_AGAIN.some(isSaid);
                /** The line that names the place, with something else instead of that. */
                const said = text.slice(names.from, names.to);
                const at = said.lastIndexOf(places[0]);
                const with_ = (word: string): string => `${said.slice(0, at)}${word}${said.slice(at + places[0].length)}`;
                const which = `cantic_maze_${port}${nth === 0 ? "" : `_${nth + 1}`}`;
                const [ahead, line, more] = isChecked(its)
                    ? [[], with_(`127.0.0.1:${port} ${places[0]}`), [...TAKES_THE_FIRST.filter(([setting]) => !isSaid(setting)).map(([setting, value]) => `${setting} ${value}`), ...(isTold ? [] : [ASKS_ONCE])]]
                    : [
                          [
                              "# While this file is there, Cantic Maze runs and looks at every visitor first. Else they go straight to your website.",
                              `@${which} file {`,
                              `\troot ${folder}`,
                              `\ttry_files ${sign}`,
                              "}",
                              `vars ${which} ${dialled(place)}`,
                              `vars @${which} ${which} 127.0.0.1:${port}`,
                          ],
                          with_(`{vars.${which}}`),
                          isTold ? [] : [WAITS, ASKS_ONCE],
                      ];
                for (const [setting, value, isOurs] of isChecked(its) ? TAKES_THE_FIRST : []) {
                    inner.filter(({ words }) => isOurs && words[0] === setting).forEach((one) => edits.instead(one, [`${setting} ${value}`]));
                }
                // The website is to hear the name that it has heard until now, and not that of whichever of the two is asked.
                inner.filter(({ words }) => words.slice(1).some((word) => /upstream[._]hostport|upstream[._]host/.test(word))).forEach((one) => edits.instead(one, [text.slice(one.from, one.to).replace(/\{(?:http\.reverse_proxy\.)?upstream[._]host(?:port)?\}/g, places[0].replace(/^https?:\/\//, ""))]));
                if (names !== its) {
                    // The place stands on a line of its own, inside of the block that the rest has to stand before.
                    if (ahead.length > 0) {
                        edits.add(its, ahead);
                    }
                    edits.instead(names, [line, ...more]);
                } else {
                    const further = more.map((one) => `\t${one}`);
                    edits.instead(its, its.inner === undefined ? [...ahead, `${line} {`, ...further, "}"] : [...ahead, line, ...further]);
                }
            }
            return edits.done();
        },
    };
}
