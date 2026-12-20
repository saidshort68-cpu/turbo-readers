#!/bin/sh
# Démarre le serveur local (visible seulement depuis cet ordinateur) puis ouvre l'application.
RES="$(cd "$(dirname "$0")/../Resources" && pwd)"
URL="http://localhost:8777/"
PY=/Library/Frameworks/Python.framework/Versions/3.14/bin/python3
[ -x "$PY" ] || PY=/usr/bin/python3
if [ "$(curl -s -m 2 "${URL}__ping")" != "turbo" ]; then
  # Un ancien serveur sans mise à jour tourne peut-être encore : on le remplace.
  for p in $(lsof -ti tcp:8777 2>/dev/null); do ps -p "$p" -o command= | grep -q "http.server 8777\|mac-server.py" && kill "$p"; done
  sleep 0.5
  nohup "$PY" "$RES/mac-server.py" "$RES/web" >/dev/null 2>&1 &
  for i in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5; [ "$(curl -s -m 1 "${URL}__ping")" = "turbo" ] && break; done
fi
if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$URL"
else
  open "$URL"
fi
