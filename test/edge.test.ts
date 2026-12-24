// The part of the plugin for Next.js runs where Next.js runs a middleware up to version 15: in a place of its own that is not Node.
// What it finds there that this place does not have it warns of while a website is built, and that is the first thing its owner sees of the plugin.

import * as fs from "node:fs";
import * as path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

/** What Next.js 14 and 15 warn of, from their own list (EDGE_UNSUPPORTED_NODE_APIS), and whatever is asked of "process" but its settings. */
const WARNED_OF = new Set([
    "clearImmediate", "setImmediate", "BroadcastChannel", "ByteLengthQueuingStrategy", "CompressionStream", "CountQueuingStrategy", "DecompressionStream", "DomException", "MessageChannel", "MessageEvent",
    "MessagePort", "ReadableByteStreamController", "ReadableStreamBYOBRequest", "ReadableStreamDefaultController", "TransformStreamDefaultController", "WritableStreamDefaultController",
]);
const SOURCE = path.join(import.meta.dirname, "../src");

/** The files that one of the plugin's is made of. What only names a type is gone once it is built. */
function partsOf(file: string, all = new Set<string>()): Set<string> {
    if (!all.has(file)) {
        all.add(file);
        const { outputText } = ts.transpileModule(fs.readFileSync(path.join(SOURCE, file), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
        [...outputText.matchAll(/\bfrom "\.\/([\w-]+)\.js"/g)].forEach(([, name]) => partsOf(`${name}.ts`, all));
    }
    return all;
}

function warnedOfIn(file: string): string[] {
    const found: string[] = [];
    const look = (node: ts.Node) => {
        if (ts.isTypeNode(node)) {
            return;
        }
        const isPart = ts.isPropertyAccessExpression(node.parent ?? node) && (node.parent as ts.PropertyAccessExpression).name === node;
        if (ts.isIdentifier(node) && WARNED_OF.has(node.text) && !isPart) {
            found.push(`${file}: ${node.text}`);
        }
        if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "process" && node.name.text !== "env") {
            found.push(`${file}: process.${node.name.text}`);
        }
        ts.forEachChild(node, look);
    };
    look(ts.createSourceFile(file, fs.readFileSync(path.join(SOURCE, file), "utf8"), ts.ScriptTarget.ES2022, true));
    return found;
}

describe("the part for Next.js", () => {
    it("has nothing in it that Next.js warns of while a website is built", () => {
        const parts = [...partsOf("next.ts")];
        expect(parts.length).toBeGreaterThan(15);
        expect(parts.flatMap(warnedOfIn)).toEqual([]);
        // It would be found: the part for a server in Node uses some of it.
        expect(warnedOfIn("node.ts")).toContain("node.ts: setImmediate");
    });
});
