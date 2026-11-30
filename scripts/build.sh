#!/usr/bin/env sh
# Copy exactly the public site files into dist/ for deployment.
set -eu
cd "$(dirname "$0")/.."

# Refresh the GitHub graph so the deployed snapshot is never stale.
# A failed fetch (offline, GitHub hiccup) keeps the previous snapshot.
if command -v node >/dev/null 2>&1; then
  node scripts/fetch-contributions.mjs || echo "warning: contributions refresh failed; keeping the old snapshot" >&2
fi
rm -rf dist
mkdir -p dist
cp index.html styles.css favicon.svg dist/
cp -R assets js data dist/
echo "dist/ ready: $(find dist -type f | wc -l) files"
