#!/bin/bash
# Builds the newest Laramac and MacSec on this Mac and installs them, for when GitHub has no free Mac.
#   curl -fsSL https://raw.githubusercontent.com/Pino10/laramac/main/build-here.sh | bash
# One of them only:
#   curl -fsSL https://raw.githubusercontent.com/Pino10/laramac/main/build-here.sh | bash -s laramac
#
# The code comes from the main branch on GitHub. Nothing is published, no password or token is
# needed, and your settings and data are kept. The app you have now is replaced only after the new
# one is built and its signature checks out.
set -euo pipefail

say() { printf '\033[1m%s\033[0m\n' "$*"; }
fail() { printf '\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

main() {
  [ "$(uname -s)" = "Darwin" ] || fail "This runs on macOS."
  case "$(uname -m)" in
    arm64) ARCH=arm64; OUT=mac-arm64 ;;
    x86_64) ARCH=x64; OUT=mac ;;
    *) fail "Unsupported Mac: $(uname -m)" ;;
  esac
  local apps="${*:-laramac macsec}" a
  for a in $apps; do case "$a" in laramac | macsec) ;; *) fail "Unknown app: $a. Use laramac or macsec." ;; esac; done

  # Node.js 22 or newer: yours, Homebrew's, or the one Laramac installed.
  good_node() { [ -x "$1/node" ] && [ -x "$1/npm" ] && [ "$("$1/node" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge 22 ]; }
  local dir found=""
  for dir in "$(dirname "$(command -v node 2>/dev/null || echo /none/node)")" /opt/homebrew/bin /usr/local/bin "$HOME"/.laramac/runtimes/node/bin "$HOME"/.laramac/runtimes/node-versions/*/bin "$HOME"/.nvm/versions/node/*/bin; do
    if good_node "$dir"; then found="$dir"; break; fi
  done
  [ -n "$found" ] || fail "Node.js 22 or newer is needed. In Laramac: Languages, Node.js, Install. Then run this again."
  export PATH="$found:$PATH"

  WORK=$(mktemp -d)
  trap 'rm -rf "$WORK"' EXIT
  # Everything is built first. Only then are the apps closed and replaced.
  for a in $apps; do build "$a"; done
  for a in $apps; do install_app "$a"; done
  say "Done."
}

name_of() { [ "$1" = laramac ] && echo Laramac || echo MacSec; }

build() {
  local name src log
  name=$(name_of "$1"); src="$WORK/$1"; log="$WORK/$1.log"
  mkdir -p "$src"
  say "Downloading the newest $name code…"
  curl -fsSL "https://codeload.github.com/Pino10/$1/tar.gz/refs/heads/main" | tar -xz -C "$src" --strip-components 1
  say "Building $name $(cd "$src" && node -p "require('./package.json').version"). This takes a few minutes…"
  if ! (cd "$src" && export CSC_IDENTITY_AUTO_DISCOVERY=false && npm ci --no-audit --no-fund && npm run build && npx electron-builder --mac dir "--$ARCH" --publish never) </dev/null >"$log" 2>&1; then
    tail -25 "$log" >&2
    fail "$name could not be built. Nothing was changed."
  fi
  codesign --verify --deep --strict "$src/dist/$OUT/$name.app" || fail "$name's signature did not check out. Nothing was changed."
}

install_app() {
  local name dest sudo=""
  name=$(name_of "$1"); dest="/Applications/$name.app"
  if pgrep -xq "$name"; then
    say "Closing $name…"
    osascript -e "quit app \"$name\"" >/dev/null 2>&1 || true
    for _ in 1 2 3 4 5 6 7 8 9 10; do pgrep -xq "$name" || break; sleep 1; done
    if pgrep -xq "$name"; then fail "$name is still open. Quit it, then run this again."; fi
  fi
  say "Installing $name…"
  [ -w /Applications ] || sudo=sudo
  $sudo rm -rf "$dest.new"
  $sudo ditto "$WORK/$1/dist/$OUT/$name.app" "$dest.new"
  $sudo rm -rf "$dest"
  $sudo mv "$dest.new" "$dest"
  open "$dest"
}

main "$@"
