#!/bin/sh
# Re-run the migration proof on fresh /tmp clones; the real repos are only read.
#   sh migrations/chugg/prove.sh   (from the operbe repo, after npm run build)
set -e
repo=$(cd "$(dirname "$0")/../.." && pwd)
src="${CHUGG:-$HOME/Projects/Chugg}"
work=$(mktemp -d /tmp/operbe-chugg-XXXX)
git clone -q "$src/Chugg Spec" "$work/spec"
git clone -q "$src/Chugg Graph" "$work/graph"
echo "before: $(node "$repo/dist/cli.js" check "$work/spec" | tail -1)"
node --disable-warning=ExperimentalWarning "$repo/migrations/chugg/rename.ts" "$work/spec"
echo "after:  $(node "$repo/dist/cli.js" check "$work/spec" | tail -1)"
# The Graph, with operbe installed from a packed tarball.
(cd "$repo" && npm pack --silent --pack-destination "$work" >/dev/null)
cp -R "$src/Chugg Graph/node_modules" "$work/graph/" && rm -rf "$work/graph/node_modules/operbe"
(cd "$work/graph" && npm install --silent --no-audit --no-fund "$work"/operbe-*.tgz)
cp "$repo/migrations/chugg/graph/checks/operbe.ts" "$work/graph/checks/operbe.ts"
(cd "$work/graph" && CHUGG_SPEC="$work/spec" node --disable-warning=ExperimentalWarning checks/operbe.ts)
echo "kept in $work"
