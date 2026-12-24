#!/bin/sh
# Puts the PHP plugin together: php/dist/cantic-maze-<version>.zip, with one folder in it, as WordPress
# wants it. The same zip has the file for every other PHP website (standalone.php).
#
#   php/build.sh            the zip websites get from us: it brings itself up to date, signed
#   WPORG=1 php/build.sh    the one for wordpress.org, which updates plugins itself
#
# rules.json is the plugin's one list of signs, the same for JavaScript and PHP. It is copied in
# here, and so are the ranges search engines publish, as they are today.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
VERSION=$(node -p "require('$ROOT/package.json').version")
OUT=${OUT:-"$ROOT/php/dist"}

grep -q "Version: *$VERSION\$" "$ROOT/php/cantic-maze/cantic-maze.php" || { echo "cantic-maze.php has another version than $VERSION."; exit 1; }
grep -q "VERSION = '$VERSION'" "$ROOT/php/cantic-maze/lib/Maze.php" || { echo "lib/Maze.php has another version than $VERSION."; exit 1; }
grep -q "Stable tag: $VERSION\$" "$ROOT/php/cantic-maze/readme.txt" || { echo "readme.txt has another version than $VERSION."; exit 1; }

sh "$ROOT/php/copy-in.sh"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
cp -R "$ROOT/php/cantic-maze" "$WORK/"
rm -f "$WORK/cantic-maze/config.php" "$WORK/cantic-maze/site-key.php"
if [ -n "${WPORG:-}" ]; then
    # There WordPress brings it up to date itself, and it is for WordPress alone.
    rm "$WORK/cantic-maze/updater.php" "$WORK/cantic-maze/standalone.php"
    sed -i.bak '/^ \* Update URI:/d' "$WORK/cantic-maze/cantic-maze.php" && rm "$WORK/cantic-maze/cantic-maze.php.bak"
fi
mkdir -p "$OUT"
rm -f "$OUT/cantic-maze-$VERSION.zip"
# The same files make the same zip, whenever it is made.
find "$WORK/cantic-maze" -exec touch -t 202601010000 {} +
(cd "$WORK" && find cantic-maze -type f | LC_ALL=C sort | zip -X -q "$OUT/cantic-maze-$VERSION.zip" -@)
echo "Packed cantic-maze-$VERSION.zip: $(unzip -l "$OUT/cantic-maze-$VERSION.zip" | tail -1 | awk '{print $2}') files, $(wc -c < "$OUT/cantic-maze-$VERSION.zip" | tr -d ' ') bytes."
