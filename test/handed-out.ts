// The plugin for PHP as a maze service hands it out, for the tests of whatever takes it from there.

import { createHash } from "node:crypto";
import { deflateRawSync } from "node:zlib";

/** A zip with some files, every other one pressed. */
export function zipOf(files: Record<string, string>): Buffer {
    const [parts, directory]: [Buffer[], Buffer[]] = [[], []];
    let at = 0;
    Object.entries(files).forEach(([name, text], number) => {
        const [plain, named] = [Buffer.from(text), Buffer.from(name)];
        const bytes = number % 2 === 0 ? deflateRawSync(plain) : plain;
        const head = Buffer.alloc(30);
        head.write("PK\x03\x04", "latin1");
        head.writeUInt16LE(number % 2 === 0 ? 8 : 0, 8);
        head.writeUInt32LE(bytes.length, 18);
        head.writeUInt32LE(plain.length, 22);
        head.writeUInt16LE(named.length, 26);
        // Something more is said of a file in one place than in the other.
        head.writeUInt16LE(4, 28);
        const entry = Buffer.alloc(46);
        entry.write("PK\x01\x02", "latin1");
        head.copy(entry, 10, 8, 26);
        entry.writeUInt16LE(named.length, 28);
        entry.writeUInt32LE(at, 42);
        parts.push(head, named, Buffer.alloc(4), bytes);
        directory.push(entry, named);
        at += 34 + named.length + bytes.length;
    });
    const end = Buffer.alloc(22);
    end.write("PK\x05\x06", "latin1");
    end.writeUInt16LE(Object.keys(files).length, 10);
    end.writeUInt32LE(at, 16);
    return Buffer.concat([...parts, ...directory, end]);
}

/** The plugin as a maze service hands it out, signed with a key that is made up for it. */
export async function handedOut(files: Record<string, string>, version = "0.16.0"): Promise<{ signedWith: string; answer: (url: string) => Response }> {
    const zip = zipOf(Object.fromEntries(Object.entries(files).map(([name, text]) => [`cantic-maze/${name}`, text])));
    const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const said = `cantic-decoy-plugin:${version}:${createHash("sha256").update(zip).digest("hex")}`;
    const signature = Buffer.from(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, Buffer.from(said))).toString("base64");
    return {
        signedWith: Buffer.from(await crypto.subtle.exportKey("spki", publicKey)).toString("base64"),
        answer: (url) => (url.endsWith("/pkg/wordpress.json") ? Response.json({ version, signature }) : url.endsWith(`/pkg/cantic-maze-${version}.zip`) ? new Response(new Uint8Array(zip)) : new Response("", { status: 404 })),
    };
}
