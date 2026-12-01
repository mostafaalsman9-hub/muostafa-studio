#!/bin/bash
# Builds the APK. Needs ANDROID SDK pieces at $SDK (build-tools 34, platform 34), JDK, node.
set -e
cd "$(dirname "$0")"
SDK=${SDK:-$HOME/sdk/sdkroot}; BT=$SDK/build-tools/34.0.0; AJ=$SDK/platforms/android-34/android.jar
VER=${1:-1.0}
rm -rf out && mkdir -p out/classes out/assets/web out/res
(cd web && node build.mjs ../out/assets/web)
$BT/aapt2 compile --dir android/res -o out/res.zip
$BT/aapt2 link -o out/base.apk -I $AJ --manifest android/AndroidManifest.xml --version-name $VER --version-code ${2:-1} -R out/res.zip -A out/assets --min-sdk-version 26 --target-sdk-version 34
javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath $AJ -d out/classes $(find android/src -name '*.java')
$BT/d8 --release --lib $AJ --output out out/classes/com/muostafa/studio/*.class
(cd out && zip -q -r base.apk classes.dex && true)
$BT/zipalign -f 4 out/base.apk out/aligned.apk
[ -f signing/release.keystore ] || { mkdir -p signing; keytool -genkeypair -keystore signing/release.keystore -storepass studio-pass -keypass studio-pass -alias studio -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=MUOSTAFA Studio" >/dev/null 2>&1; }
$BT/apksigner sign --ks signing/release.keystore --ks-pass pass:studio-pass --key-pass pass:studio-pass --out out/muostafa-studio-v$VER.apk out/aligned.apk
$BT/apksigner verify out/muostafa-studio-v$VER.apk && echo BUILT out/muostafa-studio-v$VER.apk
