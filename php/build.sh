#!/bin/sh
# Puts the PHP plugin together: php/dist/cantic-decoy-<version>.zip, with one folder in it, as WordPress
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

grep -q "Version: *$VERSION\$" "$ROOT/php/cantic-decoy/cantic-decoy.php" || { echo "cantic-decoy.php has another version than $VERSION."; exit 1; }
grep -q "VERSION = '$VERSION'" "$ROOT/php/cantic-decoy/lib/Decoy.php" || { echo "lib/Decoy.php has another version than $VERSION."; exit 1; }
grep -q "Stable tag: $VERSION\$" "$ROOT/php/cantic-decoy/readme.txt" || { echo "readme.txt has another version than $VERSION."; exit 1; }

sh "$ROOT/php/copy-in.sh"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
cp -R "$ROOT/php/cantic-decoy" "$WORK/"
rm -f "$WORK/cantic-decoy/config.php" "$WORK/cantic-decoy/site-key.php"
if [ -n "${WPORG:-}" ]; then
    # There WordPress brings it up to date itself, and it is for WordPress alone.
    rm "$WORK/cantic-decoy/updater.php" "$WORK/cantic-decoy/standalone.php"
    sed -i.bak '/^ \* Update URI:/d' "$WORK/cantic-decoy/cantic-decoy.php" && rm "$WORK/cantic-decoy/cantic-decoy.php.bak"
fi
mkdir -p "$OUT"
rm -f "$OUT/cantic-decoy-$VERSION.zip"
# The same files make the same zip, whenever it is made.
find "$WORK/cantic-decoy" -exec touch -t 202601010000 {} +
(cd "$WORK" && find cantic-decoy -type f | LC_ALL=C sort | zip -X -q "$OUT/cantic-decoy-$VERSION.zip" -@)
echo "Packed cantic-decoy-$VERSION.zip: $(unzip -l "$OUT/cantic-decoy-$VERSION.zip" | tail -1 | awk '{print $2}') files, $(wc -c < "$OUT/cantic-decoy-$VERSION.zip" | tr -d ' ') bytes."
