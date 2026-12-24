import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { leftBehind } from "../src/page.js";

const digestOf = (siteKey: string) => createHash("sha256").update(`cantic-decoy-page:${siteKey}`).digest("hex");
const LINKS = ["/keys-3f9a2c.json", "/settings-91bc4e.json", "/api/private/20261207-7d21aa/keys", "/deploy-0c44fe/config.json"];
const NOTES = ["TODO: remove /staging-1a2b3c/.env before launch"];
const sites = Array.from({ length: 400 }, (_, at) => `cd_site-${at}`);

describe("what is left behind in a page", () => {
    it("names every way in once, and shows nobody anything", () => {
        for (const site of sites) {
            const markup = leftBehind(digestOf(site), LINKS, NOTES);
            for (const path of [...LINKS, "/staging-1a2b3c/.env"]) {
                expect(markup.split(path).length - 1, `${site}: ${path} in ${markup}`).toBe(1);
            }
            // Only comments, blocks of data and templates: nothing a browser shows, runs or fetches.
            const left = markup
                .replace(/<!--(?:(?!-->)[\s\S])*-->/g, "")
                .replace(/<script (?:type="application\/json" (?:id|data)[^>]*|id="[^"]+" type="application\/json")>[^<]*<\/script>/g, "")
                .replace(/<template id="[^"]+">(?:(?!<\/template>)[\s\S])*<\/template>/g, "");
            expect(left, markup).toBe("");
            // A link that stands in the page and is hidden is a trap to anybody who reads the source.
            expect(markup).not.toMatch(/\b(?:hidden|nofollow|tabindex|display|trap|plugin|honeypot|maze)\b/i);
            expect(markup.length).toBeLessThan(620);
            expect(leftBehind(digestOf(site), LINKS, NOTES)).toBe(markup);
        }
    });

    it("writes a block of settings that reads as one, each address under a name that fits it", () => {
        let blocks = 0;
        for (const site of sites) {
            const markup = leftBehind(digestOf(site), LINKS, NOTES);
            const block = /<script [^>]*>(\{[^<]*\})<\/script>/.exec(markup)?.[1];
            if (block === undefined) {
                continue;
            }
            blocks++;
            const entries = Object.entries(JSON.parse(block) as Record<string, string>);
            expect(entries.length).toBeGreaterThan(1);
            for (const [name, value] of entries.slice(1)) {
                expect(LINKS).toContain(value);
                expect(name, value).toMatch(/keys/.test(value) ? /key|credential|token|secret/i : /config|setting|param|option|override|feature/i);
            }
        }
        expect(blocks).toBeGreaterThan(150);
    });

    it("leaves no two websites with the same things in the same words", () => {
        // What stands between the addresses, for every website: the words, the tags, the order.
        const written = sites.map((site) => [...LINKS, ...NOTES].reduce((text, path) => text.replaceAll(path, "@"), leftBehind(digestOf(site), LINKS, NOTES)));
        expect(new Set(written).size).toBeGreaterThan(350);
        const count = new Map<string, number>();
        for (const text of written) {
            for (const word of new Set(text.match(/[\w.-]{3,}(?:="[^"@]*")?/g) ?? [])) {
                count.set(word, (count.get(word) ?? 0) + 1);
            }
        }
        const everywhere = [...count].filter(([word, times]) => times > sites.length / 3 && !/^(?:href|script|template|application|json|type="application\/json")$/.test(word));
        expect(everywhere).toEqual([]);
    });

    it("takes one address, none, and more than it has names for", () => {
        expect(leftBehind(digestOf("a"), [], [])).toBe("");
        expect(leftBehind(digestOf("a"), [], ["note /x"])).toBe("<!-- note /x -->");
        const many = Array.from({ length: 30 }, (_, at) => `/keys-${at}a.json`);
        for (const site of sites.slice(0, 40)) {
            expect(leftBehind(digestOf(site), LINKS.slice(0, 1), [])).toContain(LINKS[0]);
            expect(() => leftBehind(digestOf(site), many, [])).not.toThrow();
        }
    });
});
