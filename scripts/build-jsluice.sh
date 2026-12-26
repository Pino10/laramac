#!/bin/sh
# Builds jsluice (Bishop Fox, MIT) from one fixed version of its source, for both kinds of Mac.
# Its authors publish no ready-made downloads. Go checks every module against go.sum.
set -eu
COMMIT=0ddfab153e060a9eeaded4d8669233f7c071e7e4
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git -C "$work" init -q
git -C "$work" fetch -q --depth 1 https://github.com/BishopFox/jsluice "$COMMIT"
git -C "$work" checkout -q FETCH_HEAD
test "$(git -C "$work" rev-parse HEAD)" = "$COMMIT"
for pair in arm64:arm64:arm64 x64:amd64:x86_64; do
  out="$root/build/jsluice/${pair%%:*}"
  rest=${pair#*:}
  mkdir -p "$out"
  (cd "$work" && CGO_ENABLED=1 GOOS=darwin GOARCH="${rest%%:*}" CC="clang -arch ${rest#*:}" go build -mod=readonly -trimpath -ldflags="-s -w" -o "$out/jsluice" ./cmd/jsluice)
  cp "$work/LICENSE" "$out/jsluice-LICENSE.txt"
done
echo "jsluice built."
