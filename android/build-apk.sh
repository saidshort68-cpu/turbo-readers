#!/bin/bash
# Fabrique l'APK de Turbo Readers à partir du dossier app.
# Chaque fabrication augmente le numéro de version : la tablette accepte la mise à jour et garde les données.
set -euo pipefail
cd "$(dirname "$0")"
HERE="$PWD"; WEB="$HERE/../app"; OUT="$HERE/.."
JAVA_HOME="${JAVA_HOME:-$HOME/Library/Android/jdk/Contents/Home}"
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
BT="$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)"
JAR="$(ls -d "$SDK"/platforms/android-*/android.jar | sort -V | tail -1)"
export PATH="$JAVA_HOME/bin:$PATH"

KS="$HERE/signature/turbo-readers.jks"; PW_FILE="$HERE/signature/mot-de-passe.txt"
if [ ! -f "$KS" ]; then
  # Créée une seule fois. Sans ce fichier, impossible de mettre à jour l'application sans la désinstaller.
  head -c 18 /dev/urandom | base64 | tr -d '/+=' > "$PW_FILE"
  keytool -genkeypair -keystore "$KS" -alias turbo -keyalg RSA -keysize 3072 -validity 36500 \
    -storepass "$(cat "$PW_FILE")" -keypass "$(cat "$PW_FILE")" -dname "CN=Turbo Readers" >/dev/null
fi

NAME="$(grep -o "APP_VERSION = '[^']*'" "$WEB/app.js" | cut -d"'" -f2)"
CODE=$(( $(cat version-code.txt) + 1 ))

# Version du contenu : la même numérotation sert pour le site, la tablette et le Mac.
# minApk change seulement si la partie Android change : sinon la tablette se met à jour toute seule.
NATIVE_HASH="$(cat AndroidManifest.xml $(find src res -type f | sort) | shasum -a 256 | cut -d' ' -f1)"
if [ "$NATIVE_HASH" != "$(cat native-hash.txt 2>/dev/null)" ]; then echo "$NATIVE_HASH" > native-hash.txt; echo "$CODE" > min-apk.txt; fi
UPDATE_URL="$(cat update-url.txt 2>/dev/null || true)"; APK_URL="$(cat apk-url.txt 2>/dev/null || true)"
python3 - "$WEB" "$NAME" "$CODE" "$(cat min-apk.txt)" "$UPDATE_URL" "$APK_URL" <<'PY'
import hashlib, json, os, sys
web, name, code, min_apk, update_url, apk_url = sys.argv[1:]
files = {f: hashlib.sha256(open(os.path.join(web, f), 'rb').read()).hexdigest()
         for f in sorted(os.listdir(web)) if f.rsplit('.', 1)[-1] in ('html', 'js', 'css', 'png', 'webmanifest')}
json.dump({'version': name, 'build': int(code), 'minApk': int(min_apk), 'updateUrl': update_url, 'apkUrl': apk_url, 'files': files},
          open(os.path.join(web, 'version.json'), 'w'), indent=1)
PY

B="$HERE/build"; rm -rf "$B"; mkdir -p "$B/classes" "$B/dex" "$B/assets/www"
cp "$WEB"/*.html "$WEB"/*.js "$WEB"/*.css "$WEB"/*.png "$WEB"/*.webmanifest "$WEB/version.json" "$B/assets/www/"
rm -f "$B/assets/www/sw.js"

"$BT/aapt2" compile --dir res -o "$B/res.zip"
"$BT/aapt2" link -o "$B/unsigned.apk" -I "$JAR" --manifest AndroidManifest.xml -R "$B/res.zip" -A "$B/assets" \
  --min-sdk-version 24 --target-sdk-version 34 --version-code "$CODE" --version-name "$NAME"
javac -source 8 -target 8 -classpath "$JAR" -Xlint:-options -d "$B/classes" $(find src -name '*.java')
(cd "$B/classes" && jar cf "$B/classes.jar" .)
"$BT/d8" --release --lib "$JAR" --min-api 24 --output "$B/dex" "$B/classes.jar"
(cd "$B/dex" && zip -q "$B/unsigned.apk" classes.dex)
"$BT/zipalign" -f -p 4 "$B/unsigned.apk" "$B/aligned.apk"
mkdir -p "$OUT/APK Android"; APK="$OUT/APK Android/Turbo-Readers-$NAME-build$CODE.apk"
"$BT/apksigner" sign --v4-signing-enabled false --ks "$KS" --ks-key-alias turbo --ks-pass "file:$PW_FILE" --out "$APK" "$B/aligned.apk"
"$BT/apksigner" verify "$APK"
echo "$CODE" > version-code.txt
rm -rf "$B"
echo "APK prêt : $APK (version $NAME, numéro $CODE)"
