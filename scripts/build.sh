#!/usr/bin/env sh
# Copy exactly the public site files into dist/ for deployment.
set -eu
cd "$(dirname "$0")/.."
rm -rf dist
mkdir -p dist
cp index.html styles.css favicon.svg dist/
cp -R assets js data dist/
echo "dist/ ready: $(find dist -type f | wc -l) files"
