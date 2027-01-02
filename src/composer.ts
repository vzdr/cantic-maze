// What a website's composer.json has Composer do once everything is installed. With Drupal, TYPO3 and Magento the first page is no file of the website's own: Composer
// writes it anew each time, and the line that loads the plugin is gone with it. So Composer runs one thing more after that, which puts the line back (php/cantic-maze/again.php).
// Where the plugin's folder is gone it does nothing. All else in the file stays as its owner wrote it, to the letter.

import { type Entry, entriesAt, entryOf, gapBefore, itemsAt } from "./manifest.js";

const EVENTS = ["post-install-cmd", "post-update-cmd"];
/** What does that. folder is the plugin's, and seen the ones that a first page is in, all from where composer.json is: Magento has two. */
export const putsBack = (folder: string, ...seen: string[]): string => `@php -r "@include './${folder}/again.php';" ${seen.join(" ")}`;
const OURS = /^@php -r "@include '\.\/[^']*\/again\.php';"(?: \S+)+$/;

/** What writes a website's first page whenever Composer installs. */
const WRITES_IT = /^(?:drupal\/core-composer-scaffold|typo3\/cms-(?:core|composer-installers)|magento\/magento-composer-installer|(?:magento|mage-os)\/product-(?:community|enterprise)-edition)$/;

/** What stands in a composer.json, as far as it matters here. */
function manifest(composer: string | null): { require?: Record<string, string>; config?: { "vendor-dir"?: string } } {
    try {
        return (JSON.parse(composer ?? "{}") ?? {}) as ReturnType<typeof manifest>;
    } catch {
        return {}; // Nobody can say what a website needs then.
    }
}

/** The names of the packages that a website needs where it runs. */
export const requiredBy = (composer: string | null): string[] => Object.keys(manifest(composer).require ?? {});

/** The plugin's name for Composer, and the folder that it lies in where Composer has put it into a website (php/composer). Undefined where it has not. */
export const COMPOSERS_NAME = "cantic/maze";
export const byComposer = (composer: string | null): string | undefined => (requiredBy(composer).includes(COMPOSERS_NAME) ? `${manifest(composer).config?.["vendor-dir"] ?? "vendor"}/${COMPOSERS_NAME}/maze` : undefined);

export const writesFirstPage = (composer: string): boolean => requiredBy(composer).some((name) => WRITES_IT.test(name));

const valueOf = (source: string, { from, to }: Pick<Entry, "from" | "to">): unknown => JSON.parse(source.slice(from, to));
const put = (source: string, at: number, text: string, to = at): string => source.slice(0, at) + text + source.slice(to);
/** One step further in than a gap goes. */
const stepIn = (gap: string): string => (gap.includes("\n") ? `${gap}${gap.slice(gap.lastIndexOf("\n") + 1)}` : gap);

/** Adds an entry behind the last one of an object. In one that has none it goes on the same line: by that it is known later on that the object was there before. */
function withEntry(source: string, open: number, entry: string): string {
    const last = entriesAt(source, open).at(-1);
    return last === undefined ? put(source, open, `{ ${entry} }`, source.indexOf("}", open) + 1) : put(source, last.to, `,${gapBefore(source, last.at)}${entry}`);
}

function withCommand(source: string, event: string, command: string): string {
    const said = JSON.stringify(command);
    const scripts = entryOf(source, "scripts");
    if (scripts === undefined) {
        const top = source.indexOf("{");
        const first = entriesAt(source, top)[0];
        const gap = first === undefined ? "\n    " : gapBefore(source, first.at);
        return withEntry(source, top, `"scripts": {${stepIn(gap)}"${event}": ${said}${gap}}`);
    }
    const its = entriesAt(source, scripts.from).find(({ name }) => name === event);
    if (its === undefined) {
        return withEntry(source, scripts.from, `"${event}": ${said}`);
    }
    const value = valueOf(source, its);
    if (typeof value === "string") {
        // The two spaces say that it was no list before.
        return put(source, its.from, `[ ${source.slice(its.from, its.to)}, ${said} ]`, its.to);
    }
    const last = itemsAt(source, its.from).at(-1);
    return last === undefined ? put(source, its.from, `[${said}]`, its.to) : put(source, last.to, `,${gapBefore(source, last.from) || " "}${said}`);
}

/** Cuts one out of a list or an object, with what stands between it and its neighbour. */
function without(source: string, all: { from: number; to: number }[], at: number): string {
    const [before, next] = [all[at - 1], all[at + 1]];
    return next !== undefined ? source.slice(0, all[at].from) + source.slice(next.from) : before !== undefined ? source.slice(0, before.to) + source.slice(all[at].to) : put(source, all[at].from, "", all[at].to);
}

function withoutCommand(source: string, event: string): string {
    const scripts = entryOf(source, "scripts");
    if (scripts === undefined) {
        return source;
    }
    const all = entriesAt(source, scripts.from).map(({ name, at, from, to }) => ({ name, from: at, to, value: { from, to } }));
    const nth = all.findIndex(({ name }) => name === event);
    if (nth < 0) {
        return source;
    }
    const { value } = all[nth];
    const said = valueOf(source, value);
    if (typeof said === "string") {
        if (!OURS.test(said)) {
            return source;
        }
        if (all.length > 1) {
            return without(source, all, nth);
        }
        // It was the only one. An object on a single line was there before, with nothing in it.
        const whole = entriesAt(source, source.indexOf("{")).map(({ name, at, to }) => ({ name, from: at, to }));
        return source.slice(scripts.from, scripts.to).includes("\n") ? without(source, whole, whole.findIndex(({ name }) => name === "scripts")) : put(source, scripts.from, "{}", scripts.to);
    }
    const items = itemsAt(source, value.from);
    const mine = items.findIndex((item) => OURS.test(String(valueOf(source, item))));
    if (mine < 0) {
        return source;
    }
    const wasNoList = items.length === 2 && source.slice(value.from, value.from + 2) === "[ " && !source.slice(value.from, value.to).includes("\n");
    return wasNoList ? put(source, value.from, source.slice(items[1 - mine].from, items[1 - mine].to), value.to) : without(source, items, mine);
}

/** Whether it has the line put back, wherever the first page is. */
export const putsItBack = (composer: string): boolean => withoutAgain(composer) !== composer;

/** A composer.json without what is put into it here. */
export const withoutAgain = (composer: string): string => [...EVENTS].reverse().reduce(withoutCommand, composer);

/** The same composer.json, which has the line put back after each install. Null where that cannot be done with certainty. */
export function withAgain(composer: string, command: string): string | null {
    try {
        const before = withoutAgain(composer);
        const after = EVENTS.reduce((source, event) => withCommand(source, event, command), before);
        const { scripts, ...rest } = JSON.parse(after) as Record<string, unknown>;
        const { scripts: were, ...others } = JSON.parse(before) as Record<string, unknown>;
        const isThere = EVENTS.every((event) => [(scripts as Record<string, unknown>)[event]].flat().includes(command));
        const isRest = JSON.stringify(rest) === JSON.stringify(others) && Object.entries((were ?? {}) as object).every(([name, said]) => EVENTS.includes(name) || JSON.stringify((scripts as Record<string, unknown>)[name]) === JSON.stringify(said));
        return isThere && isRest && withoutAgain(after) === before ? after : null;
    } catch {
        return null;
    }
}
