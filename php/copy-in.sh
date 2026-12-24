#!/bin/sh
# Copies in what the PHP plugin shares with the rest: the rules, and the ranges that search engines and
# the scanners of good repute publish.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
node - "$ROOT" <<'JS'
const fs = require("node:fs");
const [root] = process.argv.slice(2);
const read = (file) => JSON.parse(fs.readFileSync(`${root}/${file}`, "utf8"));
const lists = ["crawlers", "scanners"].map((name) => read(`php/${name}.json`));
const each = lists.map((known) => Object.values(known.lists).flat());
if (each.some((ranges) => ranges.length < 100 || ranges.some((range) => typeof range !== "string"))) {
    throw new Error("the ranges of the search engines or of the scanners were not found");
}
fs.writeFileSync(`${root}/php/cantic-decoy/known.json`, JSON.stringify({ taken: lists[0].taken, ranges: [...new Set(each.flat())].sort() }));
fs.writeFileSync(`${root}/php/cantic-decoy/rules.json`, JSON.stringify(read("rules.json")));
JS
