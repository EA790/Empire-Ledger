#!/bin/sh
# Builds the Studio Android APK and signs it with the release keystore.
#
#   sh tools/build_studio_apk.sh
#
# Output: artifacts/tsbe-studio.apk
#
# Everything heavy lives outside the saved tree:
#   ~/.cache/freecode-deps/android   JDK 21 and the Android SDK
#   /tmp/tsbe-studio-apk             the generated Capacitor/Gradle project
#
# The signing passwords are read from _engine/TSBE/keys/keystore.properties and
# are never printed. The APK is signed with apksigner rather than a Gradle
# signing block, so the release build stays unmodified and the signature can be
# verified independently afterwards.
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
CACHE="$HOME/.cache/freecode-deps/android"
WORK="${TSBE_APK_WORK:-/tmp/tsbe-studio-apk}"
KEYSTORE="$ROOT/_engine/TSBE/keys/tsbe-release.jks"
KEYPROPS="$ROOT/_engine/TSBE/keys/keystore.properties"
SDK="$CACHE/sdk"
BUILD_TOOLS="$SDK/build-tools/35.0.0"
OUT="$ROOT/artifacts/tsbe-studio.apk"

[ -d "$CACHE/jdk21" ] || { echo "missing JDK: run the toolchain step in README"; exit 1; }
[ -d "$SDK/platforms/android-35" ] || { echo "missing Android SDK platform 35"; exit 1; }
[ -f "$KEYSTORE" ] || { echo "missing keystore: $KEYSTORE"; exit 1; }
[ -f "$KEYPROPS" ] || { echo "missing keystore properties: $KEYPROPS"; exit 1; }

export JAVA_HOME="$CACHE/jdk21"
export ANDROID_SDK_ROOT="$SDK"
export ANDROID_HOME="$SDK"
export PATH="$JAVA_HOME/bin:$SDK/platform-tools:$BUILD_TOOLS:$PATH"

echo "== web bundle"
cd "$ROOT"
./node_modules/.bin/vite build --config vite.studio.config.ts > /tmp/studio-web.log 2>&1 || {
  tail -20 /tmp/studio-web.log
  exit 1
}
# Capacitor serves index.html; Vite names the output after the entry's source.
mv -f dist-studio/studio.html dist-studio/index.html

echo "== capacitor project"
rm -rf "$WORK"
mkdir -p "$WORK/www"
cp -r dist-studio/. "$WORK/www/"
cp "$ROOT/package.json" "$WORK/package.json"
ln -s "$ROOT/node_modules" "$WORK/node_modules"
cat > "$WORK/capacitor.config.json" <<JSON
{
  "appId": "com.tsbe.studio",
  "appName": "TSBE Studio",
  "webDir": "www",
  "server": { "androidScheme": "https" },
  "android": {
    "allowMixedContent": false,
    "adjustMarginsForEdgeToEdge": "force"
  }
}
JSON

cd "$WORK"
"$ROOT/node_modules/.bin/cap" add android > /tmp/cap-add.log 2>&1 || {
  tail -25 /tmp/cap-add.log
  exit 1
}
"$ROOT/node_modules/.bin/cap" sync android > /tmp/cap-sync.log 2>&1 || {
  tail -25 /tmp/cap-sync.log
  exit 1
}

echo "== launcher icon and theme"
# `cap sync` rewrites the template resources, so the monogram and the black
# system bars are applied after it and before Gradle reads them.
sh "$ROOT/tools/make_studio_icons.sh" "$WORK/android/app/src/main/res"
python3 "$ROOT/tools/patch_studio_android.py" "$WORK/android/app/src/main/res"

echo "== gradle release build"
cd "$WORK/android"
# Gradle takes a few minutes on a cold cache. It runs in the background and this
# script waits for the result, so a caller with a shorter command timeout can
# still let the build finish. Lint is skipped: it doubles the build time and the
# UI checks cover the app.
printf '\norg.gradle.jvmargs=-Xmx1200m -XX:MaxMetaspaceSize=512m\norg.gradle.workers.max=2\n' >> gradle.properties
rm -f /tmp/studio-gradle.log
sh ./gradlew --no-daemon --console=plain -x lintVitalRelease -x lint assembleRelease > /tmp/studio-gradle.log 2>&1 &
GRADLE_PID=$!
while kill -0 "$GRADLE_PID" 2>/dev/null; do sleep 3; done
wait "$GRADLE_PID" || {
  tail -40 /tmp/studio-gradle.log
  exit 1
}

UNSIGNED="$WORK/android/app/build/outputs/apk/release/app-release-unsigned.apk"
[ -f "$UNSIGNED" ] || { echo "gradle produced no release APK"; tail -20 /tmp/studio-gradle.log; exit 1; }

echo "== sign"
# Read the four values without echoing them. `storeFile` is ignored: the script
# signs from $KEYSTORE directly, so the APK carries the same key.
set -a
# shellcheck disable=SC1090
. "$KEYPROPS"
set +a
mkdir -p "$(dirname -- "$OUT")"
rm -f "$OUT"
"$BUILD_TOOLS/zipalign" -f -p 4 "$UNSIGNED" "$WORK/aligned.apk"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$keyAlias" \
  --ks-pass "env:storePassword" \
  --key-pass "env:keyPassword" \
  --out "$OUT" \
  "$WORK/aligned.apk"

echo "== verify"
"$BUILD_TOOLS/apksigner" verify --print-certs "$OUT" | sed -n '1,6p'
ls -l "$OUT"
