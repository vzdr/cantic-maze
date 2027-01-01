// Where a website listens by now that this stands in front of on a Linux server (server.ts).
//
// Whoever starts a new version of it at another port writes that into the web server's settings, and has it read them. What they find there is ours, with what stood there before in a remark. So the one
// in front looks at these files as well (front.ts), and goes where the web server would have sent everybody without it, from the moment in which that would have. Nobody's file is changed for it.

import * as fs from "node:fs";

import { spareIn } from "./caddy.js";
import type { StandOptions } from "./front.js";
import { fileOn, hasReadSince, type Machine, textOn, thisMachine } from "./machine.js";
import { isSamePlace, type Place, placeFrom, placeSaid } from "./place.js";
import { type Before, goneTo, isIn, isNamed, namedIn, nowBefore, takenOut } from "./webserver.js";

/** By what name the website stands in its web server's settings, and which files of those say where it listens. */
export interface Settings {
    name: string;
    files: string[];
}
/** The same in one line, as it is handed over by the installer. */
export const settingsSaid = ({ name, files }: Settings): string => [name, ...files].join("|");
export const settingsFrom = (said: string): Settings => {
    const [name, ...files] = said.split("|");
    return { name, files };
};

/** What its files named when they were looked at last, and where it was to be looked for by that. */
export interface Seen extends Before {
    to: Place;
}
/** The same in one line, for the one that stands there next: only whoever has seen them change knows what was written last. */
export const seenSaid = ({ comesBack, counts, to }: Seen): string => [comesBack, counts, to].map((one) => (one === null ? "" : placeSaid(one))).join("|");
/** Null where nobody has seen anything yet. */
export function seenFrom(said: string): Seen | null {
    const [comesBack, counts, to = null] = said.split("|").map(placeFrom);
    return to === null ? null : { comesBack, counts, to };
}

export interface Listens {
    /** Where the website listened when this was put in front of it. */
    was: Place;
    /** What the one that stood here before has seen since. */
    saw: Seen | null;
    /** The plugin's own port. */
    port: number;
    /** Which web server hands visitors over (front.ts). */
    behind: string;
    /** Hears of all that is seen, once the web server goes by it. */
    sees?: (seen: Seen) => void;
}

/** Two changes may bear the same time, for some disks only know whole seconds. So a file is read again as long as its last change is no older than that. */
const SETTLED_MS = 3_000;

/** When a file was changed last, or a link to it, and what tells that it was. One that was put in its place may be older itself. */
function changeOf(machine: Machine, file: string): { at: number; mark: string } {
    const looks = [fs.statSync, fs.lstatSync].flatMap((look) => {
        try {
            const { ctimeMs, mtimeMs, size, ino } = look(fileOn(machine, file));
            return [{ at: ctimeMs, mark: `${ctimeMs}/${mtimeMs}/${size}/${ino}` }];
        } catch {
            return [];
        }
    });
    return { at: Math.max(0, ...looks.map(({ at }) => at)), mark: looks.map(({ mark }) => mark).join() };
}

/**
 * Says where the website is to be looked for, each time that it is asked: first where its web server is known to send everybody, and then where that would send them once it has read its files. As long as nobody has
 * changed those it costs next to nothing.
 */
export function placesOf({ name, files }: Settings, { was, saw, port, behind, sees }: Listens, machine: Machine = thisMachine()): NonNullable<StandOptions["moves"]> {
    let seen: Seen = saw ?? { comesBack: was, counts: was, to: was };
    let [mark, known, isOnlyRemark, isUnsure]: [string, Place, boolean, boolean] = ["", seen.to, false, false];
    /** What the files said when they were read last. */
    let last: string | null = null;
    /** Whether the web server goes by what its files say now. Where nobody can see that, they are taken at their word. */
    const isRead = async ({ to }: Seen): Promise<boolean> => {
        if (behind !== "Caddy") {
            return hasReadSince(machine, behind, Math.max(...files.map((file) => changeOf(machine, file).at))) ?? true;
        }
        const [, at = "localhost:2019"] = files.map((file) => /^[ \t]*admin[ \t]+([^\s{}]+)/m.exec(textOn(machine, file) ?? "")).find((said) => said !== null) ?? [];
        // Of a remark it knows nothing. Without the lines below it only a program changes that, and has it read right away.
        return isOnlyRemark || spareIn(await machine.askCaddy(at), port).every((place) => isSamePlace(place, to));
    };
    const to = async (): Promise<Place[]> => {
        const changes = files.map((file) => changeOf(machine, file));
        const now = changes.map((one) => one.mark).join();
        const texts = now === mark ? [] : files.flatMap((file) => textOn(machine, file) ?? []);
        const said = texts.join("\0");
        const [isFirst, isOther] = [last === null && saw === null, now !== mark && said !== last];
        [mark, last] = [changes.some(({ at }) => at > Date.now() - SETTLED_MS) ? "" : now, now === mark ? last : said];
        // Where ours is out, or only half of a file is written yet, they say nothing of it.
        const isSaid = isOther && texts.some((text) => isIn(text, name)) && texts.every((text) => takenOut(text, name).isWhole);
        if (isSaid) {
            const named = namedIn(texts, name, port);
            seen = { ...nowBefore(named, seen), to: goneTo(named, seen) ?? seen.to };
            isOnlyRemark = !isNamed(seen.to, named.counts);
            // Its owner's own line names the place of before, and ours another one. Nobody has seen which of them was written last, so it is where somebody listens.
            isUnsure = isFirst && !isSamePlace(seen.comesBack, seen.to);
        }
        const isNew = !isSamePlace(seen.to, known);
        if (isNew && !(await isRead(seen))) {
            return [known, seen.to];
        }
        known = seen.to;
        if (isNew || isSaid) {
            sees?.(seen);
        }
        return isUnsure && seen.comesBack !== null ? [known, seen.comesBack] : [known];
    };
    const went = (place: Place) => {
        if (isUnsure && isSamePlace(known, seen.to)) {
            [seen, known, isUnsure] = [{ ...seen, to: place }, place, false];
            sees?.(seen);
        }
    };
    return { to, went };
}
