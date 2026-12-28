#!/bin/sh
# Fetches what the build and the tests need: the shared repository at SHARED_REVISION, in .work/shared.
set -eu
cd "$(dirname "$0")/.."
mkdir -p .work
[ -e .work/shared ] || git clone -q https://github.com/snowch-labs/course-and-lab-shared.git .work/shared
git -C .work/shared cat-file -e "$(cat SHARED_REVISION)^{commit}" 2>/dev/null || git -C .work/shared fetch -q origin "$(cat SHARED_REVISION)"
git -C .work/shared checkout -q --detach "$(cat SHARED_REVISION)"
echo ".work/shared is at $(cat SHARED_REVISION)"
