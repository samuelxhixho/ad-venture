#!/usr/bin/env bash
# Builds the AD-VENTURE APK without Gradle: aapt2 -> javac -> d8 -> zipalign -> apksigner.
# The version comes from package.json (--replace-version overrides the placeholder in AndroidManifest.xml;
# the in-game updater compares it with the latest GitHub release).
# Uses the Android SDK in C:/Users/samue/android-tools/sdk (override with ANDROID_SDK=...).
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")"

SDK="${ANDROID_SDK:-C:/Users/samue/android-tools/sdk}"
BT="$SDK/build-tools/36.0.0"
AJAR="$SDK/platforms/android-29/android.jar"
JBIN="$(dirname "$(command -v javac)")"
VERSION="$(node -p "require('../package.json').version")"
CODE="$(node -p "require('../package.json').versionCode || 1")"

rm -rf build && mkdir -p build/res build/gen build/classes build/dex build/assets/www

# game files go into assets/www
cp ../index.html build/assets/www/
cp -r ../src build/assets/www/src

"$BT/aapt2.exe" compile --dir res -o build/res/res.zip
"$BT/aapt2.exe" link -o build/app.unsigned.apk -I "$AJAR" \
    --manifest AndroidManifest.xml --java build/gen \
    --version-name "$VERSION" --version-code "$CODE" --replace-version \
    --min-sdk-version 21 --target-sdk-version 29 build/res/res.zip

javac --release 11 -nowarn -encoding UTF-8 -cp "$AJAR" -d build/classes \
    $(find src build/gen -name '*.java')

"$BT/d8.bat" --release --min-api 21 --lib "$AJAR" --output build/dex \
    $(find build/classes -name '*.class')

cp build/app.unsigned.apk build/app.withdex.apk
( cd build/dex && "$JBIN/jar" uf0M ../app.withdex.apk classes.dex )
# add game files with jar (forward-slash paths; aapt2 -A on Windows writes backslashes Android can't read)
( cd build && "$JBIN/jar" uf0M app.withdex.apk assets )
if unzip -l build/app.withdex.apk | grep -q 'assets/www\\'; then echo "bad asset paths in APK" >&2; exit 1; fi

"$BT/zipalign.exe" -f -p 4 build/app.withdex.apk build/app.aligned.apk

KS="adventure.jks"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -storepass adventure123 -keypass adventure123 -alias adventure \
      -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=AD-VENTURE" >/dev/null 2>&1
fi
mkdir -p ../dist
"$BT/apksigner.bat" sign --ks "$KS" --ks-pass pass:adventure123 --key-pass pass:adventure123 \
    --out ../dist/AD-VENTURE.apk build/app.aligned.apk
"$BT/apksigner.bat" verify ../dist/AD-VENTURE.apk && echo "BUILD OK: dist/AD-VENTURE.apk ($VERSION)"
