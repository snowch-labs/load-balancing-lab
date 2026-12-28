#!/bin/sh
# Builds the guest and its saved state, site/machine/lab.bin.gz. Chapters do not need this: the machine is the same for
# every lesson, and a lesson's own files come with the lesson (site/scene.mjs). Needs Docker, Node, Playwright and .work/shared.
set -eu
cd "$(dirname "$0")"
mkdir -p out/scn
node ../.work/shared/platform/scenario/bin/scenario.js build scenario.yaml -o out/scn/shop
./run386.sh -v "$PWD:/src:ro" debian:bookworm sh /src/build-image.sh
cp out/packages.txt packages.txt
node snapshot.mjs
