#!/usr/bin/env python3
"""Patches the generated Capacitor Android resources for TSBE Studio.

`cap add android` writes a teal template: a light action-bar theme, the default
launcher vector and a splash of the Capacitor logo. This script rewrites only
those files, so it can run after every `cap sync` without disturbing the rest of
the Gradle project.

    python3 tools/patch_studio_android.py /tmp/tsbe-studio-apk/android/app/src/main/res

It is idempotent: running it twice produces the same bytes.
"""
from pathlib import Path
import sys

RES = Path(sys.argv[1] if len(sys.argv) > 1 else "android/app/src/main/res")

COLORS = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <!-- Warm black, the same ink the editor uses, so the system bars blend
         into the chrome instead of framing it in a second colour. -->
    <color name="ic_launcher_background">#0A0907</color>
    <color name="tsbe_ink">#0A0907</color>
    <color name="tsbe_gold">#D6B26E</color>
    <color name="tsbe_paper">#14110D</color>
</resources>
"""

STYLES = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <!-- The system bars are painted the editor's ink. Icons stay light because
         the ground is black; no light-bar flag is set. -->
    <style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:windowBackground">@color/tsbe_ink</item>
        <item name="android:statusBarColor">@color/tsbe_ink</item>
        <item name="android:navigationBarColor">@color/tsbe_ink</item>
        <item name="android:windowLightStatusBar">false</item>
        <item name="android:windowDrawsSystemBarBackgrounds">true</item>
        <item name="colorPrimary">@color/tsbe_gold</item>
        <item name="colorPrimaryDark">@color/tsbe_ink</item>
        <item name="colorAccent">@color/tsbe_gold</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="AppTheme">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">@null</item>
    </style>

    <!-- Android 12 and core-splashscreen read these three. The icon is the
         adaptive foreground, so the monogram is what the splash shows. -->
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="windowSplashScreenBackground">@color/tsbe_ink</item>
        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>
</resources>
"""

ADAPTIVE = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
"""


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    print(f"wrote {path}")


write(RES / "values" / "colors.xml", COLORS)
write(RES / "values" / "styles.xml", STYLES)
write(RES / "mipmap-anydpi-v26" / "ic_launcher.xml", ADAPTIVE)
write(RES / "mipmap-anydpi-v26" / "ic_launcher_round.xml", ADAPTIVE)

# Capacitor's template ships `values/ic_launcher_background.xml` with the same
# colour name as COLORS above; keeping both makes `mergeReleaseResources` fail
# with "Duplicate resources". COLORS owns the name, so drop the template copy.
stray = RES / "values" / "ic_launcher_background.xml"
if stray.exists():
    stray.unlink()
    print(f"removed {stray}")

# The template plate is teal. It is no longer referenced, but leaving it in the
# tree makes a resource dump misleading, so replace it with the ink field.
write(
    RES / "drawable" / "ic_launcher_background.xml",
    """<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:fillColor="#0A0907" android:pathData="M0,0h108v108h-108z" />
</vector>
""",
)
