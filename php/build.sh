#!/bin/sh
# Puts the PHP plugin together: php/dist/cantic-maze-<version>.zip, with one folder in it, as WordPress
# wants it. The same zip has the file for every other PHP website (standalone.php). A PrestaShop gets the
# same plugin as a module of its own: cantic-maze-prestashop-<version>.zip. And what Composer gets, cantic/maze,
# is a folder: php/dist/composer. packaging/release.sh puts that into a repository of its own.
#
#   php/build.sh          the ones websites get from us: the first brings itself up to date, signed
#   WPORG=1 php/build.sh  the one for wordpress.org, which updates plugins itself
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
grep -q "this->version = '$VERSION'" "$ROOT/php/prestashop/canticmaze.php" || { echo "canticmaze.php has another version than $VERSION."; exit 1; }

sh "$ROOT/php/copy-in.sh"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
cp -R "$ROOT/php/cantic-maze" "$WORK/"
rm -f "$WORK/cantic-maze/config.php" "$WORK/cantic-maze/site-key.php"
# These are for a WordPress.
without_wordpress() { (cd "$1" && rm cantic-maze.php readme.txt uninstall.php updater.php lib/WordPress.php); }
NAME="cantic-maze-$VERSION.zip"
if [ -n "${WPORG:-}" ]; then
    node "$ROOT/php/for-wordpress-org.mjs" "$WORK/cantic-maze"
    NAME="cantic-maze-$VERSION-wordpress-org.zip"
fi
mkdir -p "$OUT"
# Each version's files have a date of their own. PHP keeps what it has read of a file until that date is another one: with the same for all
# of them, a website whose owner unpacks a new version over the old one would go on with the old code.
DATE=$(node -p "const [a, b, c] = '$VERSION'.split('.').map(Number); new Date(Date.UTC(2026, 0, 1, 0, 0, 2 * (a * 10000 + b * 100 + c))).toISOString().replace(/\D/g, '').replace(/^(.{12})(..).*/, '\$1.\$2')")
# Zips one folder. The same files make the same zip, whenever it is made.
pack() {
    rm -f "$OUT/$2"
    find "$WORK/$1" -exec touch -t "$DATE" {} +
    (cd "$WORK" && find "$1" -type f | LC_ALL=C sort | zip -X -q "$OUT/$2" -@)
    echo "Packed $2: $(unzip -l "$OUT/$2" | tail -1 | awk '{print $2}') files, $(wc -c < "$OUT/$2" | tr -d ' ') bytes."
}
pack cantic-maze "$NAME"
[ -z "${WPORG:-}" ] || exit 0

cp -R "$ROOT/php/prestashop" "$WORK/canticmaze"
cp -R "$WORK/cantic-maze/." "$WORK/canticmaze/maze/"
without_wordpress "$WORK/canticmaze/maze"
pack canticmaze "cantic-maze-prestashop-$VERSION.zip"

rm -rf "$OUT/composer"
cp -R "$ROOT/php/composer" "$OUT/composer"
cp "$ROOT/LICENSE" "$OUT/composer/"
cp -R "$WORK/cantic-maze" "$OUT/composer/maze"
without_wordpress "$OUT/composer/maze"
# Composer puts nothing into the website's own files, and nobody uploads anything.
(cd "$OUT/composer/maze" && rm again.php lib/Setup.php)
# Whom the web server sends straight to missing.php goes through load.php as well: only that one knows where the website's settings are.
sed "s#^require __DIR__ . '/standalone.php';#require __DIR__ . '/../load.php';#" "$WORK/cantic-maze/missing.php" > "$OUT/composer/maze/missing.php"
grep -q "^require __DIR__ . '/../load.php';" "$OUT/composer/maze/missing.php" || { echo "missing.php loads the plugin in another way than this script knows."; exit 1; }
echo "Made composer/: $(find "$OUT/composer" -type f | wc -l | tr -d ' ') files."
