// What is planted in a page's source.
//
// Something that reads a page's source comes across the ways into the maze the way it comes
// across such things anywhere: in what somebody left behind. A menu that was commented out, a
// block of settings, a note. Never a link that stands in the page and is hidden: whoever reads
// pages for a living knows that for a trap at once.
//
// And no two websites leave the same things behind in the same words. Anybody can read a page's
// source, so whatever were the same on every website that has a maze would be a list of them all.
// What is left, how and in which words follows from the website's own key. The maze's service has
// no say in it.
//
// Nothing of it is ever shown, read out, focusable or fetched by a browser, and nothing runs.

/** Makes choices for one website: each by its own place in a digest of the website's key. */
function choices(digest: string): <T>(from: readonly T[]) => T {
    let at = 0;
    return (from) => {
        const piece = digest.slice(at, at + 4);
        at = (at + 4) % (digest.length - 3);
        return from[parseInt(piece, 16) % from.length] as (typeof from)[number];
    };
}

/** What the entries of a block of settings can be called, by what an address looks like it is for. */
const KEY_NAMES = ["keysUrl", "keys", "credentials", "tokens", "keySource", "keyFile", "authKeys", "tokenFile", "secretsFrom", "keyring", "apiKeys", "accessKeys"];
const CONFIG_NAMES = ["configUrl", "config", "settings", "settingsUrl", "remoteConfig", "configPath", "runtimeConfig", "params", "options", "configFrom", "overrides", "features"];
const API_NAMES = ["internalApi", "apiBase", "api", "backend", "serviceUrl", "coreApi", "opsApi", "apiInternal", "privateApi", "endpoint", "service", "upstream"];

const BLOCK_IDS = [
    "app-config", "runtime-config", "__ENV__", "site-settings", "bootstrap", "app-data", "page-config", "initial-state", "client-config", "env-data", "boot", "app-env", "server-data", "site-config",
    "ctx", "globals", "page-props", "app-state", "defaults", "setup",
];
const STAGE_NAMES = ["env", "environment", "stage", "mode", "appEnv", "target", "tier", "channel"];
const STAGES = ["production", "prod", "live", "release"];
const MENU_CLASSES = ["nav-link", "menu-item", "link", "nav-item", "nav__link", "dropdown-item", "side-link", "tab", "footer-link", "submenu"];
const MENU_IDS = ["staff-menu", "admin-nav", "menu-old", "nav-internal", "quick-links", "tools", "sidebar-legacy", "footer-more", "dev-menu", "extra-links"];

/** The word in an address that says what it is for: "keys" in /keys-3f9a2c.json. */
function wordIn(path: string): string {
    const words = path.replace(/\.[a-z]+$/i, "").split(/[^A-Za-z]+/).filter((word) => word.length > 2 && !/^[a-f]+$/i.test(word));
    return words.at(-1) ?? "link";
}

function namesFor(path: string): readonly string[] {
    if (/key|token|secret|credential|account|integration/i.test(path)) {
        return KEY_NAMES;
    }
    return /conf|setting|param|env|runtime|service|deploy|build/i.test(path) ? CONFIG_NAMES : API_NAMES;
}

/** A block of settings, as many websites carry one in their pages. */
function settingsBlock(links: readonly string[], pick: ReturnType<typeof choices>): string {
    const entries: Record<string, string> = { [pick(STAGE_NAMES)]: pick(STAGES) };
    for (const path of links) {
        const names = namesFor(path);
        const first = names.indexOf(pick(names));
        const name = [...names.slice(first), ...names.slice(0, first)].find((one) => !(one in entries));
        if (name !== undefined) {
            entries[name] = path;
        }
    }
    const written = JSON.stringify(entries).replace(/</g, "\\u003c");
    const id = pick(BLOCK_IDS);
    return pick([
        `<script type="application/json" id="${id}">${written}</script>`,
        `<script id="${id}" type="application/json">${written}</script>`,
        `<script type="application/json" data-${id.replace(/_/g, "").toLowerCase()}>${written}</script>`,
        `<!-- ${id}: ${written.replace(/--/g, "- -").replace(/>/g, "")} -->`,
    ]);
}

/** A menu somebody took out of the page and left in its source. */
function oldMenu(links: readonly string[], pick: ReturnType<typeof choices>): string {
    const named = pick([(word: string) => word, (word: string) => word.slice(0, 1).toUpperCase() + word.slice(1), (word: string) => word.toUpperCase()]);
    const css = pick(MENU_CLASSES);
    const items = links.map((path) => ({ href: escapeHtml(path), name: escapeHtml(named(wordIn(path))) }));
    const id = pick(MENU_IDS);
    return pick([
        () => `<!-- ${items.map(({ href, name }) => `<li><a href="${href}">${name}</a></li>`).join("")} -->`,
        () => items.map(({ href, name }) => `<!-- <a class="${css}" href="${href}">${name}</a> -->`).join(""),
        () => `<!-- <nav id="${id}">${items.map(({ href, name }) => `<a href="${href}">${name}</a>`).join(" ")}</nav> -->`,
        () => `<template id="${id}">${items.map(({ href, name }) => `<a class="${css}" href="${href}">${name}</a>`).join("")}</template>`,
        () => `<!--<ul class="${css}s">${items.map(({ href, name }) => `<li><a href="${href}">${name}</a></li>`).join("")}</ul>-->`,
    ])();
}

/**
 * What is planted in every page of one website: the addresses in links, each in one place, and
 * the notes. digest is a digest of the website's key, 64 characters of hex. Whoever calls this
 * has checked that the addresses are addresses and the notes are made of nothing but words.
 */
export function leftBehind(digest: string, links: readonly string[], notes: readonly string[]): string {
    const pick = choices(digest);
    const divided = pick(["settings", "menu", "both", "both"]);
    const inMenu = links.filter((_, at) => divided === "menu" || (divided === "both" && at % 2 === 1));
    const inSettings = links.filter((path) => !inMenu.includes(path));
    const parts = [
        inSettings.length > 0 ? settingsBlock(inSettings, pick) : "",
        inMenu.length > 0 ? oldMenu(inMenu, pick) : "",
        notes.map((text) => `<!-- ${text.replace(/--/g, "- -").replace(/>/g, "")} -->`).join(""),
    ];
    const first = pick([0, 1, 2]);
    return [...parts.slice(first), ...parts.slice(0, first)].join("");
}

export function escapeHtml(text: string): string {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
