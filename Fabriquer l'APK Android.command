#!/bin/bash
# Double-cliquez sur ce fichier pour fabriquer une nouvelle version de l'application Android.
"$(dirname "$0")/android/build-apk.sh"
echo; echo "Le nouvel APK est dans le dossier « APK Android ». Vous pouvez fermer cette fenêtre."
read -r -p "Appuyez sur Entrée pour fermer…"
