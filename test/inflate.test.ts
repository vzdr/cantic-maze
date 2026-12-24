import * as zlib from "node:zlib";

import { afterEach, describe, expect, it, vi } from "vitest";

import { inflated } from "../src/inflate.js";
import { opened } from "../src/small.js";

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");
const MOST = 1 << 20;
const FORM = "a=1&email=x%27+and+more";
const SYNC = { finishFlush: zlib.constants.Z_SYNC_FLUSH };

/** The same numbers every time. */
function dice(seed: number) {
    let state = seed;
    return (below: number) => {
        state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
        return (state >>> 8) % below;
    };
}

/** Texts of every kind: words that come again, letters by chance, one letter all along, and nothing. */
function texts(roll: (below: number) => number): Buffer {
    const size = [0, 1, 2, 40, 700, 9000, 70_000][roll(7)] ?? 0;
    const kind = roll(4);
    const words = ["order", "&name=", "{\"id\":", "https://", " and ", "0", "é", "\n"];
    return Buffer.from(kind === 0 ? "a".repeat(size) : kind === 1 ? Array.from({ length: size / 4 }, () => words[roll(words.length)]).join("") : Uint8Array.from({ length: size }, () => roll(kind === 2 ? 256 : 5) + (kind === 2 ? 0 : 97)));
}

describe("what was pressed", () => {
    it("is opened as zlib opens it, however it was pressed", () => {
        const roll = dice(1);
        for (let round = 0; round < 400; round++) {
            const plain = texts(roll);
            const options = { level: roll(10), strategy: roll(5), memLevel: 1 + roll(9), windowBits: 9 + roll(7) };
            for (const [how, bytes] of [["gzip", zlib.gzipSync(plain, options)], ["x-gzip", zlib.gzipSync(plain, options)], ["deflate", zlib.deflateSync(plain, options)], ["deflate", zlib.deflateRawSync(plain, options)]] as const) {
                expect(Buffer.from(inflated(bytes, how, MOST)).equals(plain), `${how} ${JSON.stringify(options)} ${plain.length}`).toBe(true);
            }
        }
    });

    it("is opened as far as it is there", () => {
        const roll = dice(2);
        const plain = Buffer.from(Array.from({ length: 300 }, () => ["order ", "item ", "x", "42"][roll(4)]).join(""));
        for (const options of [{}, { level: 0 }, { strategy: zlib.constants.Z_FIXED }]) {
            const bytes = zlib.gzipSync(plain, options);
            for (let end = 0; end <= bytes.length; end++) {
                const out = text(inflated(bytes.subarray(0, end), "gzip", MOST));
                expect(plain.toString("latin1").startsWith(out)).toBe(true);
                expect(out.length, `${JSON.stringify(options)} ${end} of ${bytes.length}`).toBeGreaterThanOrEqual(end < 11 ? 0 : zlib.gunzipSync(bytes.subarray(0, end), SYNC).length);
            }
        }
    });

    it("is opened to its last piece, with empty bytes between them or not, and whatever comes after", () => {
        const three = ["a=1&", "email=", "x"].map((part) => zlib.gzipSync(part));
        expect(text(inflated(Buffer.concat(three), "gzip", MOST))).toBe("a=1&email=x");
        expect(text(inflated(Buffer.concat(three.flatMap((part) => [part, Buffer.alloc(5)])), "gzip", MOST))).toBe("a=1&email=x");
        expect(text(inflated(Buffer.concat([...three, Buffer.from("junk")]), "gzip", MOST))).toBe("a=1&email=x");
        expect(text(inflated(Buffer.concat([zlib.deflateSync(FORM), Buffer.from("junk")]), "deflate", MOST))).toBe(FORM);
        // One that says nothing at all, five thousand times over.
        expect(text(inflated(Buffer.concat([...Array.from({ length: 5000 }, () => zlib.gzipSync("")), zlib.gzipSync(FORM)]), "gzip", MOST))).toBe(FORM);
    });

    it("is opened past all that may stand before it", () => {
        const [head, rest] = [zlib.gzipSync(FORM).subarray(0, 10), zlib.gzipSync(FORM).subarray(10)];
        const more: [number, Buffer][] = [[4, Buffer.from([3, 0, 0x1f, 0x8b, 8])], [8, Buffer.from("form.txt\0")], [16, Buffer.from("of a kind\0")], [2, Buffer.from([1, 2])]];
        for (let which = 0; which < 16; which++) {
            const with_ = more.filter((_, at) => (which & (1 << at)) !== 0);
            const flags = with_.reduce((sum, [flag]) => sum | flag, 0);
            const bytes = Buffer.concat([head.subarray(0, 3), Buffer.from([flags]), head.subarray(4), ...with_.map(([, part]) => part), rest]);
            expect(text(inflated(bytes, "gzip", MOST)), `flags ${flags}`).toBe(FORM);
        }
        expect(inflated(Buffer.concat([head.subarray(0, 3), Buffer.from([8]), head.subarray(4), Buffer.from("a name without an end")]), "gzip", MOST)).toHaveLength(0);
    });

    it("is opened whichever of the two it says it is, as Koa does", () => {
        expect(text(inflated(zlib.deflateSync(FORM), "gzip", MOST))).toBe(FORM);
        expect(text(inflated(zlib.gzipSync(FORM), "deflate", MOST))).toBe(FORM);
    });

    it("gives no more than so much, however much is in it", () => {
        for (const options of [{}, { level: 0 }]) {
            const bytes = zlib.gzipSync("b".repeat(300_000), options);
            expect(inflated(bytes, "gzip", 1000)).toHaveLength(1000);
            expect(inflated(Buffer.concat([bytes, bytes]), "gzip", 450_000)).toHaveLength(450_000);
        }
    });

    it("is nothing where it was not pressed", () => {
        for (const plain of ["", "a", "not pressed", FORM, "\x1f", "\x1f\x8b", "\x1f\x8b\x08", "\0\0\0\0", "{}"]) {
            expect(inflated(Buffer.from(plain, "latin1"), "gzip", MOST), JSON.stringify(plain)).toHaveLength(0);
        }
    });

    it("never fails and is soon over, whatever somebody makes of it", () => {
        const roll = dice(3);
        const whole = [zlib.gzipSync(texts(dice(9))), zlib.gzipSync("abc ".repeat(9000)), zlib.gzipSync(FORM, { strategy: zlib.constants.Z_FIXED }), zlib.deflateSync(FORM.repeat(50))];
        for (let round = 0; round < 6000; round++) {
            const bytes = Buffer.from(whole[roll(whole.length)] ?? []);
            for (let changes = 1 + roll(4); changes > 0; changes--) {
                bytes[roll(bytes.length)] = roll(256);
            }
            expect(inflated(bytes, roll(2) === 0 ? "gzip" : "deflate", 50_000).length).toBeLessThanOrEqual(50_000);
        }
        // As much as is ever looked at: nothing but short words, nothing but new codes, and nothing but beginnings.
        const longest = [Buffer.alloc(128 * 1024, 0xff), Buffer.concat(Array.from({ length: 6500 }, () => zlib.gzipSync(""))), zlib.gzipSync(Uint8Array.from({ length: 128 * 1024 }, () => roll(200))), Buffer.concat([zlib.gzipSync("").subarray(0, 10), Buffer.alloc(128 * 1024, 0b0000_0010)])];
        for (const [at, bytes] of longest.entries()) {
            const start = performance.now();
            inflated(bytes, "gzip", 512 * 1024);
            expect(performance.now() - start, `number ${at}`).toBeLessThan(process.env.CI ? 600 : 100);
        }
    });
});

describe("where the platform opens one piece and nothing else", () => {
    afterEach(() => vi.unstubAllGlobals());

    /** What Cloudflare has: where anything comes after the first piece it fails, and hands over nothing. */
    class Strict {
        readable: ReadableStream<Uint8Array>;
        writable: WritableStream<Uint8Array>;
        constructor(how: string) {
            const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>({
                transform(bytes, controller) {
                    const [plain, back] = how === "gzip" ? [zlib.gunzipSync(bytes, SYNC), zlib.gzipSync] : [zlib.inflateSync(bytes, SYNC), zlib.deflateSync];
                    if (!back(plain).equals(Buffer.from(bytes))) {
                        throw new TypeError("Trailing bytes after end of compressed data");
                    }
                    controller.enqueue(new Uint8Array(plain));
                },
            });
            [this.readable, this.writable] = [readable, writable];
        }
    }

    it.each([["what Node has", undefined], ["what Cloudflare has", Strict]])("a website reads the rest, and so does the plugin: with %s", async (_, stand) => {
        if (stand !== undefined) {
            vi.stubGlobal("DecompressionStream", stand);
        }
        const two = Buffer.concat([zlib.gzipSync("a=1&"), zlib.gzipSync("email=x")]);
        expect(text(await opened(zlib.gzipSync(FORM), "gzip", MOST))).toBe(FORM);
        expect(text(await opened(two, "gzip", MOST))).toBe("a=1&email=x");
        expect(text(await opened(two, "x-gzip", MOST))).toBe("a=1&email=x");
        expect(text(await opened(Buffer.concat([zlib.gzipSync(FORM), Buffer.alloc(9)]), "gzip", MOST))).toBe(FORM);
        expect(text(await opened(Buffer.concat([zlib.deflateSync(FORM), Buffer.from("junk")]), "deflate", MOST))).toBe(FORM);
        expect(text(await opened(zlib.deflateSync(FORM), "gzip", MOST))).toBe(FORM);
        expect(await opened(Buffer.from(FORM), "gzip", MOST)).toHaveLength(0);
        expect(await opened(Buffer.from(FORM), "br", MOST)).toHaveLength(0);
    });
});
