#!/bin/sh
# Renders the TSBE Studio launcher icons into a Capacitor res/ directory.
#
#   sh tools/make_studio_icons.sh /tmp/tsbe-studio-apk/android/app/src/main/res
#
# Legacy icons (ic_launcher, ic_launcher_round) are full-bleed: black ground,
# gold hexagon, gold monogram. The adaptive foreground is transparent and keeps
# the mark inside the 66 dp safe circle so any launcher mask crops nothing.
#
# resvg is pinned. It is not part of the project because it is a build tool; the
# script fetches that exact release into the dependency cache when it is absent,
# so a restored workspace can rebuild the APK from source.
set -eu

RES="${1:?usage: make_studio_icons.sh <android res dir>}"
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
CACHE="$HOME/.cache/freecode-deps/resvg"
VERSION="0.51.0"
RESVG="$CACHE/$VERSION/resvg"

if [ ! -x "$RESVG" ]; then
  echo "resvg $VERSION missing; fetching it into $CACHE/$VERSION"
  mkdir -p "$CACHE/$VERSION"
  # The release tag is v-prefixed; the asset name is not. Pick the arch so an
  # arm64 workstation can rebuild the same icons.
  case "$(uname -m)" in
    aarch64|arm64) ARCH=aarch64 ;;
    *) ARCH=x86_64 ;;
  esac
  URL="https://github.com/linebender/resvg/releases/download/v$VERSION/resvg-linux-$ARCH.tar.gz"
  TMP="$(mktemp -d)"
  curl -fsSL "$URL" -o "$TMP/resvg.tar.gz" || {
    echo "could not download resvg; install it at $RESVG" >&2
    rm -rf "$TMP"
    exit 1
  }
  tar -xzf "$TMP/resvg.tar.gz" -C "$TMP"
  found="$(find "$TMP" -type f -name resvg | head -1)"
  [ -n "$found" ] || { echo "resvg archive had no binary" >&2; rm -rf "$TMP"; exit 1; }
  cp "$found" "$RESVG"
  chmod +x "$RESVG"
  rm -rf "$TMP"
fi

render() {
  # render <svg> <density dir> <name> <px>
  "$RESVG" -w "$4" -h "$4" "$1" "$RES/$2/$3.png"
}

for pair in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  density="${pair%%:*}"
  size="${pair##*:}"
  mkdir -p "$RES/mipmap-$density"
  render "$ROOT/tools/icons/studio-icon.svg" "mipmap-$density" ic_launcher "$size"
  render "$ROOT/tools/icons/studio-icon.svg" "mipmap-$density" ic_launcher_round "$size"
done

for pair in mdpi:108 hdpi:162 xhdpi:216 xxhdpi:324 xxxhdpi:432; do
  density="${pair%%:*}"
  size="${pair##*:}"
  mkdir -p "$RES/mipmap-$density"
  render "$ROOT/tools/icons/studio-foreground.svg" "mipmap-$density" ic_launcher_foreground "$size"
done

# A 512 px copy for the Play listing and the docs; not packaged by Gradle.
mkdir -p "$ROOT/artifacts"
"$RESVG" -w 512 -h 512 "$ROOT/tools/icons/studio-icon.svg" "$ROOT/artifacts/tsbe-studio-icon.png"

echo "icons rendered into $RES"
