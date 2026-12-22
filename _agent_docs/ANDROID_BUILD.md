# Building the Android app

Two separate builds live behind "Android":

1. **The Studio APK** — the React Studio wrapped in Capacitor, signed and
   installable. This is what `artifacts/tsbe-studio.apk` is, and
   `tools/build_studio_apk.sh` is the real pipeline.
2. **The native gameplay library** — the Rust core plus the Java fallback from
   `_engine/TSBE/gameplay-java`, packaged as `libtsbe_native.so` and
   `libtsbe_jni.so` inside an app.

This workspace does not have the Android SDK installed, so nothing below was run
here. The Java package itself is built and tested (`./build.sh`, 89 checks) and
the JNI shim compiles, but the SDK and Gradle steps are the documented path, not
a claim that the APK was rebuilt this round.

## Piece list

| Piece | Version used by the script | Why |
| --- | --- | --- |
| JDK | 21 | Gradle's Android plugin requires 17+ |
| Android SDK platform | 35 | `compileSdk` / `targetSdk` 35 |
| Build tools | 35.0.0 | `zipalign`, `apksigner`, `aapt2` |
| Platform tools | latest | `adb` |
| Node + Capacitor | from the repo's `node_modules` | wraps the Studio bundle |

`tools/build_studio_apk.sh` expects them at:

```
~/.cache/freecode-deps/android/jdk21        # JAVA_HOME
~/.cache/freecode-deps/android/sdk          # ANDROID_SDK_ROOT
```

Keep them outside the project: they are several gigabytes and must not end up in
the saved tree.

## Install the JDK

Any JDK 21 distribution works. With a tarball:

```sh
export CACHE="$HOME/.cache/freecode-deps/android"
mkdir -p "$CACHE"
curl -L -o /tmp/jdk21.tar.gz \
  https://api.adoptium.net/v3/binary/latest/21/ga/linux/x64/jdk/hotspot/normal/eclipse
mkdir -p "$CACHE/jdk21"
tar -xzf /tmp/jdk21.tar.gz -C "$CACHE/jdk21" --strip-components=1
"$CACHE/jdk21/bin/java" -version
```

On Debian/Ubuntu with root, `apt install openjdk-21-jdk` is equivalent; then
point the script at that JDK by exporting `JAVA_HOME` before running it (the
script sets its own, so either mirror the layout above or edit the two paths at
the top of the script).

## Install the SDK without Android Studio

The command-line tools are enough.

```sh
export CACHE="$HOME/.cache/freecode-deps/android"
export SDK="$CACHE/sdk"
mkdir -p "$SDK/cmdline-tools"

curl -L -o /tmp/cmdline-tools.zip \
  https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
unzip -q /tmp/cmdline-tools.zip -d /tmp/cmdline-tools
mv /tmp/cmdline-tools/cmdline-tools "$SDK/cmdline-tools/latest"

export JAVA_HOME="$CACHE/jdk21"
yes | "$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" --licenses
"$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" \
  "platform-tools" "platforms;android-35" "build-tools;35.0.0"
```

Check the result:

```sh
ls "$SDK/platforms/android-35"
"$SDK/build-tools/35.0.0/aapt2" version
```

If `sdkmanager` exits with an `UnsupportedClassVersionError`, it is running under
an older Java: set `JAVA_HOME` to the JDK 21 above before calling it.

## Build the Studio APK

```sh
cd /path/to/project
sh tools/build_studio_apk.sh
```

What it does, in order:

1. Builds the Studio-only bundle with `vite.studio.config.ts` and renames
   `studio.html` to `index.html`.
2. Creates a Capacitor project in `/tmp/tsbe-studio-apk` (override with
   `TSBE_APK_WORK`), symlinking `node_modules` instead of reinstalling.
3. Generates the launcher icons and patches the theme so the system bars stay
   black.
4. Runs `./gradlew assembleRelease -x lint` with a bounded heap, in the
   background, so a short-lived shell does not kill it.
5. Aligns with `zipalign`, signs with
   `_engine/TSBE/keys/tsbe-release.jks` using passwords from
   `_engine/TSBE/keys/keystore.properties`, and verifies with `apksigner`.

Output: `artifacts/tsbe-studio.apk`.

Never paste the keystore passwords into a chat, a commit, or a shell command:
the script reads them from the properties file and passes them to `apksigner`
through the environment.

Verify a build without installing it:

```sh
SB="$HOME/.cache/freecode-deps/android/sdk/build-tools/35.0.0"
"$SB/apksigner" verify -v artifacts/tsbe-studio.apk
"$SB/aapt2" dump badging artifacts/tsbe-studio.apk | head -3
```

Installing, with USB debugging enabled:

```sh
adb install -r artifacts/tsbe-studio.apk
adb shell am start -n com.tsbe.studio/.MainActivity
adb logcat -s Capacitor:V Capacitor/Console:V
```

A signature mismatch on reinstall means the installed copy came from a different
key: `adb uninstall com.tsbe.studio` first, then install.

## Package the native gameplay libraries

The Java fallback talks to Rust through `libtsbe_jni.so`, which forwards to
`libtsbe_native.so`. Build the Rust core for the device ABI and place both in
`jniLibs`:

```sh
rustup target add aarch64-linux-android
cargo build -p tsbe-native --release --target aarch64-linux-android
mkdir -p android/app/src/main/jniLibs/arm64-v8a
cp target/aarch64-linux-android/release/libtsbe_native.so \
   android/app/src/main/jniLibs/arm64-v8a/
cp _engine/TSBE/gameplay-java/build/native/libtsbe_jni.so \
   android/app/src/main/jniLibs/arm64-v8a/
```

`cargo-ndk` automates the NDK plumbing (`cargo ndk -t arm64-v8a build --release`)
if you have the NDK installed. The Capacitor Studio app does not need any of
this; the libraries belong to the native gameplay app.

Then run the Gradle build as usual:

```sh
cd android
./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

`./gradlew assembleDebug` on a clean checkout is the plain-Android path; it does
not build the Studio bundle, so it expects `android/app/src/main/assets/public`
to be populated by `cap sync` (or by the Studio script above).

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `SDK location not found` | no `local.properties` and no `ANDROID_HOME` | export `ANDROID_HOME="$SDK"` or write `sdk.dir` into `android/local.properties` |
| `license not accepted` | SDK packages installed without `--licenses` | rerun `yes \| sdkmanager --licenses` |
| `Unsupported class file major version` | Gradle running on an old JDK | `JAVA_HOME` must be JDK 17+ (21 here) |
| Gradle killed during the build | default heap too large for a small machine | the script sets `-Xmx1200m`; lower it further in `gradle.properties` |
| `UnsatisfiedLinkError: libtsbe_jni` | libraries missing or wrong ABI | check `jniLibs/<abi>` and `System.loadLibrary("tsbe_jni")` |
| App opens the fallback with a warning | `libtsbe_native.so` absent or failed | expected on a desktop JVM; on device check `adb logcat` for the recorded reason |

## What is verified, and what is not

Verified in this workspace: the Java fallback builds and passes 89 checks, the
JNI shim compiles, the Rust core and the Studio pass their suites, and
`artifacts/tsbe-studio.apk` carries the package metadata and signature from the
previous build.

Not verified here: a fresh `assembleRelease`, an install on a device, and an
emulator launch. The SDK is absent and `/dev/kvm` is root-only, so the honest
status is "the pipeline is written and its inputs are documented; the build has
not been re-run in this sandbox".
