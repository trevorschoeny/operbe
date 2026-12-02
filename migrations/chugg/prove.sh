#!/bin/sh
# Re-run the migration proof on fresh /tmp clones; the real repos are only read.
#   sh migrations/chugg/prove.sh   (from the operbe repo, after npm run build)
set -e
repo=$(cd "$(dirname "$0")/../.." && pwd)
src="${CHUGG:-$HOME/Projects/Chugg}"
work=$(mktemp -d /tmp/operbe-chugg-XXXX)
git clone -q "$src/Chugg Spec" "$work/spec"
echo "before: $(node "$repo/dist/cli.js" check "$work/spec" | tail -1)"
node --disable-warning=ExperimentalWarning "$repo/migrations/chugg/rename.ts" "$work/spec"
echo "after:  $(node "$repo/dist/cli.js" check "$work/spec" | tail -1)"
cp -R "$work/spec" "$work/again" && node --disable-warning=ExperimentalWarning "$repo/migrations/chugg/rename.ts" "$work/again" >/dev/null
diff -r -x .git -x .jj "$work/spec" "$work/again" >/dev/null && echo "a second run changes nothing" || { echo "a second run changed something"; exit 1; }
# The Graph, with operbe installed from a packed tarball. Chugg Graph is becoming Chugg Runtime;
# until graph/checks/operbe.ts moves there, this part runs only where Chugg Graph still exists.
if [ -d "$src/Chugg Graph" ]; then
git clone -q "$src/Chugg Graph" "$work/graph"
(cd "$repo" && npm pack --silent --pack-destination "$work" >/dev/null)
cp -R "$src/Chugg Graph/node_modules" "$work/graph/" && rm -rf "$work/graph/node_modules/operbe"
(cd "$work/graph" && npm install --silent --no-audit --no-fund "$work"/operbe-*.tgz)
cp "$repo/migrations/chugg/graph/checks/operbe.ts" "$work/graph/checks/operbe.ts"
(cd "$work/graph" && CHUGG_SPEC="$work/spec" node --disable-warning=ExperimentalWarning checks/operbe.ts)
else echo "no Chugg Graph at $src: the Graph check is skipped"; fi
# --at (step 5): on a colocated jj clone, describe --at a past commit equals describe of a plain checkout of it.
if command -v jj >/dev/null; then
  git clone -q "$src/Chugg Spec" "$work/jj" && (cd "$work/jj" && jj git init --colocate --quiet)
  git clone -q "$src/Chugg Spec" "$work/plain" && git -C "$work/plain" checkout -q be881b4
  a=$(node "$repo/dist/cli.js" describe "$work/jj" --at be881b4 2>/dev/null | shasum -a 256)
  b=$(node "$repo/dist/cli.js" describe "$work/plain" | shasum -a 256)
  [ "$a" = "$b" ] && echo "--at be881b4 == plain checkout: $a" || { echo "--at differs from the plain checkout"; exit 1; }
fi
echo "kept in $work"
