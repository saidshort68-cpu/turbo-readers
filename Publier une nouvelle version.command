#!/bin/bash
# Double-cliquez pour publier une nouvelle version : site, APK, et mises à jour de la tablette et du Mac.
set -euo pipefail
cd "$(dirname "$0")"
GH="$HOME/.local/bin/gh"
"$GH" auth status >/dev/null 2>&1 || { echo "Connectez-vous d'abord : $GH auth login --web"; read -r -p "Entrée pour fermer…"; exit 1; }
REPO="$(cat android/github-repo.txt)"
android/build-apk.sh
CODE="$(cat android/version-code.txt)"; NAME="$(grep -o "APP_VERSION = '[^']*'" app/app.js | cut -d"'" -f2)"
APK="APK Android/Turbo-Readers-$NAME-build$CODE.apk"
# Garde-fou : rien de personnel ni la signature ne doit partir.
if git add -A --dry-run | grep -E "signature|\.jks|mot-de-passe|\.apk"; then echo "Fichier interdit détecté, publication annulée."; exit 1; fi
git add -A
git commit -q -m "Version $NAME (n° $CODE)"
git push -q origin main
cp "$APK" "/tmp/Turbo-Readers.apk"
"$GH" release create "v$CODE" "/tmp/Turbo-Readers.apk" --repo "$REPO" --title "Turbo Readers $NAME (n° $CODE)" --notes "Version $NAME, numéro $CODE." --latest
rm -f /tmp/Turbo-Readers.apk
echo; echo "Publié. Lien de l'APK (toujours la dernière version) : $(cat android/apk-url.txt)"
read -r -p "Appuyez sur Entrée pour fermer…"
