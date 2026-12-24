// Opens what was pressed with gzip or deflate where the platform will not (RFC 1950 to 1952).
//
// What the web calls DecompressionStream opens one piece and nothing else. Where something comes after it, such as a second piece or a few empty
// bytes, it gives up, and at Cloudflare it hands over nothing at all, not even the first piece. What websites read with goes on: Node, PHP, Python, Go
// and Java open every piece there is. So whatever the platform refuses is opened once more here. No browser ever sends such a thing, and few programs do.

/** The end is reached, or it is no such thing from here on. What came out until then counts. */
const OVER = new Error("over");

/** How long a repeated part is, and how far back it lies: where each kind begins, and how many bits more say the rest. */
const LENGTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTANCES = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DISTANCE_BITS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
/** In which order the lengths of the first code are written down. */
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const LONGEST = 15;

/** A code in which what is frequent is short: how many words there are of each length, and what they stand for, in their order. */
interface Code {
    counts: Uint16Array;
    symbols: Uint16Array;
}

function codeOf(lengths: Uint8Array): Code {
    const counts = new Uint16Array(LONGEST + 1);
    for (const length of lengths) {
        counts[length] = (counts[length] ?? 0) + 1;
    }
    counts[0] = 0;
    const next = new Uint16Array(LONGEST + 2);
    for (let length = 1; length <= LONGEST; length++) {
        next[length + 1] = (next[length] ?? 0) + (counts[length] ?? 0);
    }
    const symbols = new Uint16Array(lengths.length);
    for (const [symbol, length] of lengths.entries()) {
        if (length > 0) {
            const at = next[length] ?? 0;
            symbols[at] = symbol;
            next[length] = at + 1;
        }
    }
    return { counts, symbols };
}

let known: [Code, Code] | undefined;
/** The two codes that need not be written down. */
function knownCodes(): [Code, Code] {
    known ??= [codeOf(Uint8Array.from({ length: 288 }, (_, symbol) => (symbol < 144 ? 8 : symbol < 256 ? 9 : symbol < 280 ? 7 : 8))), codeOf(new Uint8Array(30).fill(5))];
    return known;
}

/** Opens every piece there is, as far as it is there, and no further than so many bytes. */
export function inflated(bytes: Uint8Array, how: string, most: number): Uint8Array {
    const out = new Uint8Array(most);
    let [size, at, held, count] = [0, 0, 0, 0];

    const bits = (many: number): number => {
        while (count < many) {
            const byte = bytes[at++];
            if (byte === undefined) {
                throw OVER;
            }
            held |= byte << count;
            count += 8;
        }
        const value = held & ((1 << many) - 1);
        held >>>= many;
        count -= many;
        return value;
    };
    const symbolOf = ({ counts, symbols }: Code): number => {
        let [word, first, before] = [0, 0, 0];
        for (let length = 1; length <= LONGEST; length++) {
            word |= bits(1);
            const many = counts[length] ?? 0;
            if (word - first < many) {
                return symbols[before + word - first] ?? 0;
            }
            before += many;
            first = (first + many) << 1;
            word <<= 1;
        }
        throw OVER;
    };
    /** The two codes of a part that brings its own. */
    const codes = (): [Code, Code] => {
        const [letters, distances, many] = [bits(5) + 257, bits(5) + 1, bits(4) + 4];
        const short = new Uint8Array(ORDER.length);
        for (const symbol of ORDER.slice(0, many)) {
            short[symbol] = bits(3);
        }
        const code = codeOf(short);
        const lengths = new Uint8Array(letters + distances);
        for (let i = 0; i < lengths.length; ) {
            const symbol = symbolOf(code);
            if (symbol < 16) {
                lengths[i++] = symbol;
                continue;
            }
            const [value, times] = symbol === 16 ? [lengths[i - 1] ?? 0, 3 + bits(2)] : [0, symbol === 17 ? 3 + bits(3) : 11 + bits(7)];
            lengths.fill(value, i, i + times);
            i += times;
        }
        return [codeOf(lengths.subarray(0, letters)), codeOf(lengths.subarray(letters))];
    };
    const plain = () => {
        [held, count] = [0, 0];
        const [a = 0, b = 0, c = 0, d = 0] = bytes.subarray(at, at + 4);
        const length = a | (b << 8);
        if ((length ^ (c | (d << 8))) !== 0xffff) {
            throw OVER;
        }
        at += 4;
        const part = bytes.subarray(at, at + Math.min(length, most - size));
        out.set(part, size);
        size += part.length;
        at += length;
    };
    const coded = ([letters, distances]: [Code, Code], start: number) => {
        for (let symbol = symbolOf(letters); symbol !== 256; symbol = symbolOf(letters)) {
            if (size >= most) {
                throw OVER;
            }
            if (symbol < 256) {
                out[size++] = symbol;
                continue;
            }
            const length = (LENGTHS[symbol - 257] ?? 0) + bits(LENGTH_BITS[symbol - 257] ?? 0);
            const far = symbolOf(distances);
            const distance = (DISTANCES[far] ?? 0) + bits(DISTANCE_BITS[far] ?? 0);
            if (length === 0 || distance === 0 || distance > size - start) {
                throw OVER;
            }
            for (const end = Math.min(size + length, most); size < end; size++) {
                out[size] = out[size - distance] ?? 0;
            }
        }
    };
    const piece = () => {
        const start = size;
        for (let isLast = false; !isLast && size < most; ) {
            isLast = bits(1) === 1;
            const kind = bits(2);
            if (kind === 3) {
                throw OVER;
            }
            if (kind === 0) {
                plain();
            } else {
                coded(kind === 1 ? knownCodes() : codes(), start);
            }
        }
    };
    /** Goes past what stands before a piece, and says whether there is one. */
    const isPiece = (isFirst: boolean): boolean => {
        [held, count] = [0, 0];
        while (!isFirst && bytes[at] === 0) {
            at++;
        }
        const [a = 0, b = 0, c = 0, flags = 0] = bytes.subarray(at, at + 4);
        if (a !== 0x1f || b !== 0x8b || c !== 8) {
            // Some readers do not mind which of the two it says it is. And a few servers mean the bare thing by deflate.
            const isWrapped = (a & 15) === 8 && ((a << 8) | b) % 31 === 0;
            at += isWrapped ? 2 : 0;
            return isFirst && (isWrapped || how === "deflate");
        }
        at += 10;
        if ((flags & 4) !== 0) {
            at += 2 + ((bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8));
        }
        for (const named of [8, 16]) {
            const end = (flags & named) === 0 ? at - 1 : bytes.indexOf(0, at);
            at = end === -1 ? bytes.length : end + 1;
        }
        at += (flags & 2) !== 0 ? 2 : 0;
        return true;
    };

    try {
        for (let isFirst = true; at < bytes.length && size < most && isPiece(isFirst); isFirst = false) {
            piece();
            // What it says of itself at its end: a sum, and how long it is.
            at += 8;
        }
    } catch (error) {
        if (error !== OVER) {
            throw error;
        }
    }
    return out.subarray(0, size);
}
